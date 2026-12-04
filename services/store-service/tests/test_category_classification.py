import os
import sys
import json
from pathlib import Path
from datetime import date
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

STORE_DIR = str(Path(__file__).resolve().parent.parent)
for mod in list(sys.modules.keys()):
    if mod == "app" or mod.startswith("app."):
        del sys.modules[mod]
if STORE_DIR in sys.path:
    sys.path.remove(STORE_DIR)
sys.path.insert(0, STORE_DIR)

from app.main import app
from app.db.database import Base, get_db
from app.models.game import Game
from app.db.seed import seed_games


# Configura banco de dados em memória isolado com StaticPool
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
    json_serializer=lambda obj: json.dumps(obj, ensure_ascii=False)
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.clear()


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client(db_session):
    # Popula o banco de teste com a seed
    seed_games(db_session)
    with TestClient(app) as test_client:
        yield test_client


def _make_game(db, title, tags, category=""):
    """Cria um jogo mínimo para os testes de classificação."""
    game = Game(
        title=title,
        description="Descrição de teste para o jogo de classificação.",
        price=10.0,
        tags=tags,
        category=category,
        banner_url="https://example.com/banner.jpg",
        screenshots=["https://example.com/s1.jpg"],
        release_date=date(2026, 1, 1),
        publisher="Test Publisher",
        review_score=5.0,
    )
    db.add(game)
    db.commit()
    db.refresh(game)
    return game


# ==========================================
# 1. Testes Unitários — Serviço de Classificação
# ==========================================

@pytest.mark.unit
def test_classify_game_by_tags():
    """CAT-UNIT-01: Classifica o jogo a partir das tags (tag 'RPG' -> categoria RPG)."""
    from app.services.category_service import CategoryService

    result = CategoryService.classify_game(tags=["RPG", "Mundo Aberto"], existing_category=None)
    assert result == "RPG"


@pytest.mark.unit
def test_classify_game_picks_highest_score():
    """CAT-UNIT-02: Com múltiplas correspondências, escolhe a categoria de maior pontuação."""
    from app.services.category_service import CategoryService

    # Terror acerta 3 keywords (terror, sobrevivência, zumbis); Ação acerta apenas 1 (ação)
    result = CategoryService.classify_game(
        tags=["Terror", "Sobrevivência", "Zumbis", "Ação"],
        existing_category=None,
    )
    assert result == "Terror"


@pytest.mark.unit
def test_classify_game_no_match_returns_default():
    """CAT-UNIT-03: Sem correspondência com nenhuma regra, retorna a categoria padrão."""
    from app.services.category_service import CategoryService

    result = CategoryService.classify_game(tags=["Faroeste", "Cowboy"], existing_category=None)
    assert result == CategoryService.DEFAULT_CATEGORY


@pytest.mark.unit
def test_classify_normalizes_existing_category():
    """CAT-UNIT-04: Normaliza a categoria existente (minúsculas/espaços -> forma canônica)."""
    from app.services.category_service import CategoryService

    assert CategoryService.normalize_category("rpg ") == "RPG"
    assert CategoryService.normalize_category("  ação ") == "Ação"
    assert CategoryService.normalize_category("TERROR") == "Terror"


@pytest.mark.unit
def test_classify_preserves_existing_valid_category():
    """CAT-UNIT-05: Preserva uma categoria existente válida (não reclassifica)."""
    from app.services.category_service import CategoryService

    # Mesmo com tags de Terror, a categoria existente 'RPG' deve ser preservada
    result = CategoryService.classify_game(
        tags=["Terror", "Sobrevivência"],
        existing_category="RPG",
    )
    assert result == "RPG"


@pytest.mark.unit
def test_classify_empty_tags_returns_default():
    """CAT-UNIT-06: Tags vazias resultam na categoria padrão."""
    from app.services.category_service import CategoryService

    assert CategoryService.classify_game(tags=[], existing_category=None) == CategoryService.DEFAULT_CATEGORY
    assert CategoryService.classify_game(tags=None, existing_category=None) == CategoryService.DEFAULT_CATEGORY


# ==========================================
# 2. Testes de Integração — Backfill na Seed
# ==========================================

@pytest.mark.integration
def test_backfill_missing_categories(db_session):
    """CAT-INT-01: Jogos com categoria vazia/nula recebem uma categoria via backfill."""
    from app.services.category_service import CategoryService

    # Jogos sem categoria (vazia e nula)
    g1 = _make_game(db_session, "Game Sem Categoria", ["RPG", "Mundo Aberto"], category="")
    g2 = _make_game(db_session, "Game Categoria Nula", ["Terror", "Sobrevivência"], category=None)
    # Um jogo já classificado não deve ser alterado
    g3 = _make_game(db_session, "Game Já Classificado", ["Casual"], category="Casual")

    updated = CategoryService.backfill_missing_categories(db_session)

    assert updated == 2, f"Esperado 2 jogos atualizados, obtido: {updated}"

    db_session.expire_all()
    assert g1.category == "RPG", f"Esperado 'RPG', obtido: {g1.category!r}"
    assert g2.category == "Terror", f"Esperado 'Terror', obtido: {g2.category!r}"
    assert g3.category == "Casual", "Jogo já classificado não deve ser reclassificado"


@pytest.mark.integration
def test_seed_backfills_missing_categories(db_session):
    """CAT-INT-02: O fluxo de seed classifica jogos com categoria ausente (backfill on seed)."""
    from app.services.category_service import CategoryService

    # Insere um jogo sem categoria ANTES da seed
    orphan = _make_game(db_session, "Jórfão Sem Categoria", ["Simulação", "Espaço"], category="")

    # A seed deve disparar o backfill e classificar o jogo órfão
    seed_games(db_session)

    db_session.expire_all()
    refreshed = db_session.query(Game).filter(Game.title == "Jórfão Sem Categoria").first()
    assert refreshed is not None
    assert refreshed.category == "Simulação", f"Esperado 'Simulação', obtido: {refreshed.category!r}"

    # Todos os jogos do catálogo devem possuir categoria não vazia
    all_games = db_session.query(Game).all()
    assert len(all_games) > 0
    for game in all_games:
        assert game.category and str(game.category).strip(), (
            f"Jogo '{game.title}' possui categoria vazia após a seed"
        )
