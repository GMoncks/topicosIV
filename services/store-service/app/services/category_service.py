"""
Serviço de Classificação por Categoria (Phase 1 — TDD Cycle 1).

Responsabilidades:
- Normalizar categorias (whitespace e case) para a forma canônica do catálogo.
- Classificar jogos a partir das suas tags (score-based: vence a categoria com
  maior pontuação; empate ou sem correspondência -> categoria padrão).
- Executar o backfill/migração de jogos com categoria ausente ou vazia.
- Listar as categorias distintas do catálogo com contagem (Phase 2 — TDD Cycle 2).
"""

import json
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.game import Game


class CategoryService:
    # Regras de classificação: (categoria, [keywords]).
    # A correspondência é case-insensitive sobre as tags do jogo.
    CATEGORY_RULES: List[Tuple[str, List[str]]] = [
        ("RPG", ["rpg", "d&d", "soulslike", "rpg tático"]),
        ("Ação", ["ação", "hack and slash", "tiro", "roguelike", "roguelite"]),
        ("Terror", ["terror", "sobrevivência", "zumbis"]),
        ("Estratégia", ["estratégia", "quebra-cabeça", "turnos"]),
        ("Simulação", ["simulação", "agricultura", "espaço"]),
        ("Aventura", ["aventura", "metroidvania", "exploração"]),
        ("Casual", ["casual", "palavras", "trivia", "retro"]),
        ("Corrida", ["corrida", "automobilismo"]),
    ]

    # Categoria atribuída quando não há correspondência com nenhuma regra
    # (ou em caso de empate de pontuação).
    DEFAULT_CATEGORY = "Ação"

    # Categorias canônicas reconhecidas para normalização.
    # Inclui categorias do catálogo que não possuem regras de tag (ex.: Tiro).
    CANONICAL_CATEGORIES: List[str] = [category for category, _ in CATEGORY_RULES] + ["Tiro", "Outros"]

    @staticmethod
    def normalize_category(value: Any) -> str:
        """
        Normaliza uma categoria: remove espaços nas extremidades e aplica a
        forma canônica de case quando reconhecida (ex.: "rpg " -> "RPG",
        "  ação " -> "Ação", "TERROR" -> "Terror").
        Categorias não reconhecidas são retornadas apenas com o trim aplicado.
        """
        if value is None:
            return ""
        cleaned = str(value).strip()
        if not cleaned:
            return ""
        for canonical in CategoryService.CANONICAL_CATEGORIES:
            if cleaned.lower() == canonical.lower():
                return canonical
        return cleaned

    @staticmethod
    def _as_tag_list(tags: Any) -> List[str]:
        """Converte a entrada de tags (lista, JSON string ou None) em lista de strings não vazias."""
        if tags is None:
            return []
        if isinstance(tags, str):
            try:
                tags = json.loads(tags) if tags.strip() else []
            except (ValueError, TypeError):
                return []
        if not isinstance(tags, (list, tuple)):
            return []
        return [str(tag).strip() for tag in tags if str(tag).strip()]

    @classmethod
    def classify_game(cls, tags: Any, existing_category: Optional[str] = None) -> str:
        """
        Determina a categoria de um jogo.

        Regras (em ordem):
        1. Categoria existente válida é preservada (apenas normalizada).
        2. Sem tags -> categoria padrão.
        3. Score-based: cada tag que corresponde a ao menos uma keyword de uma
           categoria pontua 1 ponto para ela. Vence a maior pontuação;
           empate no topo ou zero pontos -> categoria padrão.
        """
        normalized_existing = cls.normalize_category(existing_category)
        if normalized_existing:
            return normalized_existing

        tag_list = cls._as_tag_list(tags)
        if not tag_list:
            return cls.DEFAULT_CATEGORY

        scores: Dict[str, int] = {}
        for category, keywords in cls.CATEGORY_RULES:
            score = 0
            for tag in tag_list:
                tag_norm = tag.lower()
                if any(tag_norm == keyword or keyword in tag_norm for keyword in keywords):
                    score += 1
            if score > 0:
                scores[category] = score

        if not scores:
            return cls.DEFAULT_CATEGORY

        max_score = max(scores.values())
        winners = [category for category, score in scores.items() if score == max_score]
        if len(winners) > 1:
            return cls.DEFAULT_CATEGORY
        return winners[0]

    @staticmethod
    def get_distinct_categories(db: Session) -> List[Dict[str, Any]]:
        """
        Retorna as categorias distintas do catálogo com a contagem de jogos de cada uma.

        - Ignora categorias vazias/nulas.
        - Ordena por contagem decrescente (empates resolvidos alfabeticamente).
        Formato: [{"category": "RPG", "count": 5}, ...]
        """
        rows = (
            db.query(Game.category, func.count(Game.id).label("count"))
            .filter(Game.category.isnot(None))
            .group_by(Game.category)
            .all()
        )

        results: List[Dict[str, Any]] = []
        for category, count in rows:
            cleaned = str(category).strip()
            if not cleaned:
                continue
            results.append({"category": cleaned, "count": int(count)})

        results.sort(key=lambda item: (-item["count"], item["category"]))
        return results

    @staticmethod
    def backfill_missing_categories(db: Session) -> int:
        """
        Migração/backfill do catálogo:
        - Jogos com categoria ausente/vazia recebem uma categoria derivada das tags.
        - Categorias existentes fora da forma canônica são normalizadas.
        Retorna a quantidade de registros atualizados.
        """
        updated = 0
        for game in db.query(Game).all():
            current = game.category
            if current is None or not str(current).strip():
                game.category = CategoryService.classify_game(tags=game.tags, existing_category=None)
                updated += 1
            else:
                normalized = CategoryService.normalize_category(current)
                if normalized and normalized != current:
                    game.category = normalized
                    updated += 1

        if updated > 0:
            db.commit()
        return updated
