from datetime import date
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class GameBase(BaseModel):
    title: str = Field(..., max_length=150, description="Título do jogo")
    description: str = Field(..., description="Descrição detalhada ou sinopse do jogo")
    price: float = Field(..., ge=0.0, description="Preço do jogo em R$")
    original_price: Optional[float] = Field(default=None, ge=0.0, description="Preço original sem desconto em R$")
    discount_percentage: Optional[int] = Field(default=0, ge=0, le=100, description="Percentual de desconto promocional (0 a 100)")
    tags: List[str] = Field(default_factory=list, description="Lista de tags/gêneros do jogo")
    category: str = Field(..., max_length=50, description="Categoria principal")
    banner_url: str = Field(..., description="URL da imagem de banner/capa")
    screenshots: List[str] = Field(default_factory=list, description="Lista de URLs com capturas de tela")
    trailer_url: Optional[str] = Field(default=None, max_length=500, description="URL do trailer oficial do jogo (YouTube ou similar)")
    release_date: date = Field(..., description="Data de lançamento")
    developer: str = Field(..., max_length=100, description="Estúdio original desenvolvedor")
    publisher: str = Field(..., max_length=100, description="Plataforma origem (MIST Studios ou Steam Imported)")
    review_score: float = Field(default=0.0, ge=0.0, le=10.0, description="Pontuação de avaliação (0.0 a 10.0)")
    game_file: Optional[str] = Field(default=None, description="Caminho relativo para o executável Python do jogo")


class GameCreate(GameBase):
    pass


class GameUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    original_price: Optional[float] = None
    discount_percentage: Optional[int] = None
    tags: Optional[List[str]] = None
    category: Optional[str] = None
    banner_url: Optional[str] = None
    screenshots: Optional[List[str]] = None
    trailer_url: Optional[str] = Field(default=None, max_length=500)
    release_date: Optional[date] = None
    developer: Optional[str] = None
    publisher: Optional[str] = None
    review_score: Optional[float] = None
    game_file: Optional[str] = None


class GameListItemResponse(BaseModel):
    id: int
    title: str
    price: float
    original_price: Optional[float] = None
    discount_percentage: Optional[int] = 0
    tags: List[str]
    category: str
    banner_url: str
    trailer_url: Optional[str] = None
    release_date: date
    developer: str
    publisher: str
    review_score: float
    game_file: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class GameDetailResponse(BaseModel):
    id: int
    title: str
    description: str
    price: float
    original_price: Optional[float] = None
    discount_percentage: Optional[int] = 0
    tags: List[str]
    category: str
    banner_url: str
    screenshots: List[str]
    trailer_url: Optional[str] = None
    release_date: date
    developer: str
    publisher: str
    review_score: float
    game_file: Optional[str] = None
    reviews_count: int = 0
    positive_count: int = 0
    approval_pct: Optional[float] = Field(None, description="Aprovação percentual dos reviews reais (None sem avaliações)")
    approval_label: str = Field("Sem avaliações", description="Ex.: 'Muito Positivo - 92%'")

    model_config = ConfigDict(from_attributes=True)
