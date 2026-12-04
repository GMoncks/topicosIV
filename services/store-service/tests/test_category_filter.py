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
    """Cria um jogo mínimo para os testes de filtro por categoria."""
    game = Game(
        title=title,
        description="Descrição de teste para o jogo de filtro por categoria.",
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
# 1. Testes Unitários — Serviço de Categorias
# ==========================================

@pytest.mark.unit
def test_get_distinct_categories_service(db_session):
    """CAT-UNIT-07: O serviço retorna categorias distintas com contagem correta e ordenação por contagem decrescente."""
    from app.services.category_service import CategoryService

    _make_game(db_session, "Game A", ["RPG"], category="RPG")
    _make_game(db_session, "Game B", ["RPG"], category="RPG")
    _make_game(db_session, "Game C", ["Terror"], category="Terror")

    result = CategoryService.get_distinct_categories(db_session)

    assert isinstance(result, list)
    by_category = {item["category"]: item["count"] for item in result}
    assert by_category["RPG"] == 2
    assert by_category["Terror"] == 1

    # Ordenado por contagem decrescente
    counts = [item["count"] for item in result]
    assert counts == sorted(counts, reverse=True), f"Contagens não ordenadas decrescente: {counts}"


@pytest.mark.unit
def test_get_distinct_categories_ignores_empty(db_session):
    """CAT-UNIT-08: Categorias vazias/nulas não aparecem na listagem de categorias."""
    from app.services.category_service import CategoryService

    _make_game(db_session, "Game Com Categoria", ["RPG"], category="RPG")
    _make_game(db_session, "Game Categoria Vazia", ["RPG"], category="")
    _make_game(db_session, "Game Categoria Nula", ["RPG"], category=None)

    result = CategoryService.get_distinct_categories(db_session)

    by_category = {item["category"]: item["count"] for item in result}
    # Apenas a categoria válida deve aparecer, com contagem de 1
    assert by_category == {"RPG": 1}, f"Esperado apenas {'RPG': 1}, obtido: {by_category}"


# ==========================================
# 2. Testes de Integração — Endpoint GET /games/categories
# ==========================================

@pytest.mark.integration
def test_get_games_categories_endpoint(client):
    """CAT-INT-03: GET /games/categories retorna categorias distintas com contagem, ordenadas por contagem decrescente."""
    response = client.get("/games/categories")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0

    # Estrutura de cada item
    for item in data:
        assert "category" in item
        assert "count" in item
        assert isinstance(item["category"], str)
        assert item["category"].strip() != ""
        assert isinstance(item["count"], int)
        assert item["count"] > 0

    # Ordenação por contagem decrescente
    counts = [item["count"] for item in data]
    assert counts == sorted(counts, reverse=True), f"Categorias não ordenadas por contagem decrescente: {counts}"

    # Categorias conhecidas da seed devem estar presentes
    categories = {item["category"] for item in data}
    for expected in ["RPG", "Ação", "Terror"]:
        assert expected in categories, f"Categoria esperada '{expected}' não encontrada em {categories}"

    # A soma das contagens deve corresponder ao total de jogos do catálogo
    total_games = client.get("/games?limit=100").json()
    assert sum(item["count"] for item in data) == len(total_games)


@pytest.mark.integration
def test_get_games_categories_no_empty_or_null(client):
    """CAT-INT-03b: O endpoint não retorna categorias vazias ou nulas."""
    response = client.get("/games/categories")
    assert response.status_code == 200
    data = response.json()
    for item in data:
        assert item["category"] is not None
        assert str(item["category"]).strip() != ""


# ==========================================
# 3. Testes de Integração — Filtro por categoria em GET /games
# ==========================================

@pytest.mark.integration
def test_get_games_filter_category_exact(client):
    """CAT-INT-04: GET /games?category=RPG retorna apenas jogos da categoria RPG."""
    response = client.get("/games?category=RPG")
    assert response.status_code == 200
    data = response.json()
    assert len(data) > 0
    assert all(g["category"] == "RPG" for g in data)


@pytest.mark.integration
def test_get_games_filter_category_case_insensitive(client):
    """CAT-INT-05: O filtro por categoria é case-insensitive (?category=rpg == ?category=RPG)."""
    resp_lower = client.get("/games?category=rpg")
    resp_exact = client.get("/games?category=RPG")
    assert resp_lower.status_code == 200
    assert resp_exact.status_code == 200
    data_lower = resp_lower.json()
    data_exact = resp_exact.json()
    assert len(data_lower) > 0
    assert {g["id"] for g in data_lower} == {g["id"] for g in data_exact}
    assert all(g["category"] == "RPG" for g in data_lower)


@pytest.mark.integration
def test_get_games_filter_category_trimmed(client):
    """CAT-INT-06: O filtro por categoria ignora espaços nas extremidades (?category=' RPG ')."""
    resp_trimmed = client.get("/games?category=%20RPG%20")
    resp_exact = client.get("/games?category=RPG")
    assert resp_trimmed.status_code == 200
    data_trimmed = resp_trimmed.json()
    data_exact = resp_exact.json()
    assert len(data_trimmed) > 0
    assert {g["id"] for g in data_trimmed} == {g["id"] for g in data_exact}


@pytest.mark.integration
def test_get_games_filter_category_whitespace_only_returns_all(client):
    """CAT-INT-06b: Categoria contendo apenas espaços em branco é ignorada (retorna catálogo completo)."""
    resp_blank = client.get("/games?category=%20%20%20")
    resp_all = client.get("/games")
    assert resp_blank.status_code == 200
    assert resp_all.status_code == 200
    data_blank = resp_blank.json()
    data_all = resp_all.json()
    assert len(data_blank) == len(data_all)
    assert {g["id"] for g in data_blank} == {g["id"] for g in data_all}


@pytest.mark.integration
def test_get_games_filter_category_case_insensitive_with_accents(client):
    """CAT-INT-05b: Filtro case-insensitive funciona inclusive com caracteres acentuados (AÇÃO/ação == Ação)."""
    resp_upper = client.get("/games?category=AÇÃO")
    resp_lower = client.get("/games?category=ação")
    resp_exact = client.get("/games?category=Ação")
    assert resp_upper.status_code == 200
    assert resp_lower.status_code == 200
    assert resp_exact.status_code == 200
    ids_exact = {g["id"] for g in resp_exact.json()}
    assert len(ids_exact) > 0
    assert {g["id"] for g in resp_upper.json()} == ids_exact
    assert {g["id"] for g in resp_lower.json()} == ids_exact


@pytest.mark.integration
def test_get_games_filter_category_no_results(client):
    """CAT-INT-07: Categoria inexistente retorna 200 com lista vazia."""
    response = client.get("/games?category=CategoriaInexistente")
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.integration
def test_get_games_filter_category_combined_with_search_and_price(client):
    """CAT-INT-08: O filtro por categoria combina com busca textual e faixa de preço."""
    # Categoria + busca textual
    resp_search = client.get("/games?category=RPG&search=Witcher")
    assert resp_search.status_code == 200
    data_search = resp_search.json()
    assert len(data_search) == 1
    assert data_search[0]["title"] == "The Witcher 3: Wild Hunt — Remastered"
    assert data_search[0]["category"] == "RPG"

    # Categoria + preço máximo (apenas Cyberpunk 2077: 95.40 entre os RPGs)
    resp_price = client.get("/games?category=RPG&max_price=100")
    assert resp_price.status_code == 200
    data_price = resp_price.json()
    assert len(data_price) > 0
    for game in data_price:
        assert game["category"] == "RPG"
        assert game["price"] <= 100.0
    assert any(g["title"] == "Cyberpunk 2077: Phantom Liberty" for g in data_price)


# ==========================================
# 4. Testes de Integração — Ordem das Rotas
# ==========================================

@pytest.mark.integration
def test_route_ordering_categories_not_confused_with_game_id(client):
    """CAT-INT-09: /games/categories não colide com /games/{game_id} (não é tratado como ID inteiro)."""
    # A rota de categorias deve responder 200 (e não 422 de validação de int)
    resp_categories = client.get("/games/categories")
    assert resp_categories.status_code == 200
    assert isinstance(resp_categories.json(), list)

    # A rota de detalhe por ID continua funcionando normalmente
    list_resp = client.get("/games?search=Wolverine")
    game_id = list_resp.json()[0]["id"]
    resp_detail = client.get(f"/games/{game_id}")
    assert resp_detail.status_code == 200
    assert resp_detail.json()["id"] == game_id
