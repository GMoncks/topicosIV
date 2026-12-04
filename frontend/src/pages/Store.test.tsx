  import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Store } from './Store';
import { storeApi, libraryApi } from '../api/client';
import * as AuthContextModule from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';

vi.mock('../api/client', () => ({
  storeApi: {
    listGames: vi.fn(),
    getCategories: vi.fn(),
    getRecommendations: vi.fn(),
    getWishlist: vi.fn(),
    addToWishlist: vi.fn(),
    removeFromWishlist: vi.fn(),
  },
  libraryApi: {
    getMyGames: vi.fn(),
  },
}));

vi.mock('../components/CuratorSection', () => ({
  CuratorSection: () => <div data-testid="curator-section-mock">Curator Section Mock</div>,
}));

describe('Store Page Subtab Layout and Curator Positioning', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('mist_token', 'mock-jwt-token');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: { id: 1, username: 'player1', email: 'p1@mist.local', wallet_balance: 100 },
      token: 'mock-jwt-token',
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      updateBalance: vi.fn(),
      openAuthModal: vi.fn(),
      closeAuthModal: vi.fn(),
      isAuthModalOpen: false,
      authMode: 'login',
    });
    vi.spyOn(storeApi, 'listGames').mockResolvedValue([
      {
        id: 1,
        title: 'Jogo Alpha',
        price: 50.0,
        original_price: 100.0,
        discount_percentage: 50,
        tags: ['Ação'],
        category: 'Ação',
        banner_url: '',
        release_date: '2026-01-01',
        developer: 'Dev',
        publisher: 'Pub',
        review_score: 9.0,
      },
      {
        id: 2,
        title: 'Jogo Beta',
        price: 30.0,
        tags: ['RPG'],
        category: 'RPG',
        banner_url: '',
        release_date: '2026-01-01',
        developer: 'Dev',
        publisher: 'Pub',
        review_score: 8.5,
      },
    ]);
    vi.spyOn(storeApi, 'getRecommendations').mockResolvedValue([]);
    vi.spyOn(storeApi, 'getWishlist').mockResolvedValue([{ id: 1, game_id: 2, user_id: 1, added_at: '' }]);
    vi.spyOn(libraryApi, 'getMyGames').mockResolvedValue([]);
  });

  it('exibe o Curator no topo na aba Destaques (destaques)', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('top-curator-section')).toBeInTheDocument();
      expect(screen.queryByTestId('bottom-curator-section')).not.toBeInTheDocument();
      expect(screen.getByText('Conteúdo para seus jogos')).toBeInTheDocument();
      expect(screen.getByText('Jogo Alpha')).toBeInTheDocument();
    });
  });

  it('exibe o Curator na parte de baixo na aba Lista de Desejos (wishlist)', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="wishlist" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.queryByTestId('top-curator-section')).not.toBeInTheDocument();
      expect(screen.getByTestId('bottom-curator-section')).toBeInTheDocument();
      expect(screen.getByText('Sua Lista de Desejos')).toBeInTheDocument();
      expect(screen.getByText('Jogo Beta')).toBeInTheDocument();
      expect(screen.queryByText('Jogo Alpha')).not.toBeInTheDocument();
    });
  });

  it('exibe o Curator na parte de baixo na aba Promoções (promotions)', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="promotions" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.queryByTestId('top-curator-section')).not.toBeInTheDocument();
      expect(screen.getByTestId('bottom-curator-section')).toBeInTheDocument();
      expect(screen.getByText('Ofertas e Promoções')).toBeInTheDocument();
      expect(screen.getByText('Jogo Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Jogo Beta')).not.toBeInTheDocument();
    });
  });
});

// ==========================================
// Phase 4 — TDD Cycle 4: Store page com filtro por categoria (CAT-FE-06 a CAT-FE-10)
// ==========================================

const categoryFixtures = [
  { category: 'RPG', count: 1 },
  { category: 'Ação', count: 1 },
  { category: 'Terror', count: 0 },
];

const gameFixtures = [
  {
    id: 1,
    title: 'Jogo Alpha',
    price: 50.0,
    original_price: 100.0,
    discount_percentage: 50,
    tags: ['Ação'],
    category: 'Ação',
    banner_url: '',
    release_date: '2026-01-01',
    developer: 'Dev',
    publisher: 'Pub',
    review_score: 9.0,
  },
  {
    id: 2,
    title: 'Jogo Beta',
    price: 30.0,
    tags: ['RPG'],
    category: 'RPG',
    banner_url: '',
    release_date: '2026-01-01',
    developer: 'Dev',
    publisher: 'Pub',
    review_score: 8.5,
  },
];

describe('Store Page Category Filter (Phase 4 — TDD Cycle 4: CAT-FE-06 a CAT-FE-10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('mist_token', 'mock-jwt-token');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: { id: 1, username: 'player1', email: 'p1@mist.local', wallet_balance: 100 },
      token: 'mock-jwt-token',
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      updateBalance: vi.fn(),
      openAuthModal: vi.fn(),
      closeAuthModal: vi.fn(),
      isAuthModalOpen: false,
      authMode: 'login',
    });
    vi.spyOn(storeApi, 'listGames').mockResolvedValue(gameFixtures);
    vi.spyOn(storeApi, 'getCategories').mockResolvedValue(categoryFixtures);
    vi.spyOn(storeApi, 'getRecommendations').mockResolvedValue([]);
    vi.spyOn(storeApi, 'getWishlist').mockResolvedValue([]);
    vi.spyOn(libraryApi, 'getMyGames').mockResolvedValue([]);
  });

  it('CAT-FE-06: deve renderizar a barra de filtro apenas com as categorias presentes nos jogos da aba Destaques', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    // A barra de categorias reflete dinamicamente os jogos efetivamente presentes na aba Destaques
    await waitFor(() => {
      expect(screen.getByTestId('category-chip-todos')).toBeInTheDocument();
      expect(screen.getByTestId('category-chip-RPG')).toBeInTheDocument();
      expect(screen.getByTestId('category-chip-Ação')).toBeInTheDocument();
    });

    // Contagens baseadas nos jogos da aba (RPG=1, Ação=1, total=2); categoria sem jogos não aparece
    expect(screen.getByTestId('category-chip-RPG')).toHaveTextContent('1');
    expect(screen.getByTestId('category-chip-Ação')).toHaveTextContent('1');
    expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('2');
    expect(screen.queryByTestId('category-chip-Terror')).not.toBeInTheDocument();
  });

  it('CAT-FE-07: ao clicar em uma categoria, deve rebuscar chamando listGames com o parâmetro category', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-RPG')).toBeInTheDocument();
    });

    // Chamada inicial (sem filtro)
    expect(storeApi.listGames).toHaveBeenCalledTimes(1);
    expect(storeApi.listGames).toHaveBeenLastCalledWith({});

    fireEvent.click(screen.getByTestId('category-chip-RPG'));

    await waitFor(() => {
      expect(storeApi.listGames).toHaveBeenCalledTimes(2);
    });
    expect(storeApi.listGames).toHaveBeenLastCalledWith({ category: 'RPG' });
  });

  it('CAT-FE-08: o grid deve exibir apenas os jogos retornados para a categoria selecionada', async () => {
    vi.spyOn(storeApi, 'listGames')
      .mockResolvedValueOnce(gameFixtures)
      .mockResolvedValueOnce([gameFixtures[1]]); // apenas o jogo de RPG

    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Jogo Alpha')).toBeInTheDocument();
      expect(screen.getByText('Jogo Beta')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('category-chip-RPG'));

    await waitFor(() => {
      expect(screen.getByText('Jogo Beta')).toBeInTheDocument();
      expect(screen.queryByText('Jogo Alpha')).not.toBeInTheDocument();
    });
  });

  it('CAT-FE-09: ao selecionar uma categoria, a paginação deve ser resetada para a página 1', async () => {
    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-RPG')).toBeInTheDocument();
    });

    // Reduz para 1 item por página para criar 2 páginas (2 jogos)
    fireEvent.change(screen.getByRole('combobox', { name: /jogos por p/i }), { target: { value: '1' } });
    await waitFor(() => {
      expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima Página' }));
    await waitFor(() => {
      expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
    });

    // Seleciona uma categoria -> volta para a página 1
    fireEvent.click(screen.getByTestId('category-chip-RPG'));
    await waitFor(() => {
      expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
    });
  });

  it('CAT-FE-10: deve exibir o estado vazio com o nome da categoria quando a categoria selecionada não retorna jogos', async () => {
    vi.spyOn(storeApi, 'listGames')
      .mockResolvedValueOnce(gameFixtures)
      .mockResolvedValueOnce([]); // categoria sem jogos na resposta da API

    render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Jogo Alpha')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('category-chip-RPG'));

    await waitFor(() => {
      expect(screen.getByText('Nenhum título encontrado na categoria "RPG".')).toBeInTheDocument();
    });
    expect(screen.queryByText('Jogo Alpha')).not.toBeInTheDocument();
    expect(screen.queryByText('Jogo Beta')).not.toBeInTheDocument();
  });

  it('deve ajustar categorias e contadores na aba Promoções conforme os jogos em oferta', async () => {
    const promoFixtures = [
      ...gameFixtures,
      {
        id: 3,
        title: 'Jogo Gamma',
        price: 40.0,
        original_price: 80.0,
        discount_percentage: 50,
        tags: ['Ação'],
        category: 'Ação',
        banner_url: '',
        release_date: '2026-01-01',
        developer: 'Dev',
        publisher: 'Pub',
        review_score: 8.0,
      },
      {
        id: 4,
        title: 'Jogo Delta',
        price: 25.0,
        original_price: 50.0,
        discount_percentage: 50,
        tags: ['Terror'],
        category: 'Terror',
        banner_url: '',
        release_date: '2026-01-01',
        developer: 'Dev',
        publisher: 'Pub',
        review_score: 8.2,
      },
    ];
    // Jogos em promoção: Jogo Alpha (Ação), Jogo Gamma (Ação), Jogo Delta (Terror). Jogo Beta (RPG) sem desconto.
    vi.spyOn(storeApi, 'listGames').mockResolvedValue(promoFixtures);

    render(
      <CartProvider>
        <Store activeSubTab="promotions" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('3');
      expect(screen.getByTestId('category-chip-Ação')).toHaveTextContent('2');
      expect(screen.getByTestId('category-chip-Terror')).toHaveTextContent('1');
    });

    // RPG não possui jogos em promoção, logo não aparece nos chips
    expect(screen.queryByTestId('category-chip-RPG')).not.toBeInTheDocument();

    // Ao filtrar por Terror, os contadores dos chips da aba permanecem intactos e só Jogo Delta aparece
    vi.spyOn(storeApi, 'listGames').mockResolvedValueOnce([promoFixtures[3]]);
    fireEvent.click(screen.getByTestId('category-chip-Terror'));

    await waitFor(() => {
      expect(screen.getByText('Jogo Delta')).toBeInTheDocument();
      expect(screen.queryByText('Jogo Alpha')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('3');
    expect(screen.getByTestId('category-chip-Ação')).toHaveTextContent('2');
    expect(screen.getByTestId('category-chip-Terror')).toHaveTextContent('1');
  });

  it('deve ajustar categorias e contadores na aba Lista de Desejos conforme os jogos favoritados', async () => {
    vi.spyOn(storeApi, 'getWishlist').mockResolvedValue([
      { id: 10, game_id: 2, user_id: 1, added_at: '' }, // Jogo Beta (RPG)
    ]);

    render(
      <CartProvider>
        <Store activeSubTab="wishlist" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('1');
      expect(screen.getByTestId('category-chip-RPG')).toHaveTextContent('1');
    });

    // Ação e Terror não estão na wishlist, portanto não devem aparecer
    expect(screen.queryByTestId('category-chip-Ação')).not.toBeInTheDocument();
    expect(screen.queryByTestId('category-chip-Terror')).not.toBeInTheDocument();
  });

  it('deve ocultar a barra de categorias na aba Lista de Desejos quando não houver jogos favoritados', async () => {
    vi.spyOn(storeApi, 'getWishlist').mockResolvedValue([]);

    render(
      <CartProvider>
        <Store activeSubTab="wishlist" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Nenhum título por aqui.')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('category-filter-bar')).not.toBeInTheDocument();
  });

  it('deve resetar o filtro selecionado e recalcular contadores ao alternar de subaba', async () => {
    vi.spyOn(storeApi, 'getWishlist').mockResolvedValue([
      { id: 10, game_id: 2, user_id: 1, added_at: '' }, // Jogo Beta (RPG)
    ]);

    const { rerender } = render(
      <CartProvider>
        <Store activeSubTab="destaques" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('2');
      expect(screen.getByTestId('category-chip-Ação')).toHaveTextContent('1');
    });

    // Seleciona Ação em Destaques
    fireEvent.click(screen.getByTestId('category-chip-Ação'));
    await waitFor(() => {
      expect(screen.getByTestId('category-chip-Ação')).toHaveAttribute('aria-pressed', 'true');
    });

    // Muda para Lista de Desejos (onde só há RPG) -> reseta filtro e atualiza chips
    rerender(
      <CartProvider>
        <Store activeSubTab="wishlist" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-chip-todos')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('category-chip-todos')).toHaveTextContent('1');
      expect(screen.getByTestId('category-chip-RPG')).toHaveTextContent('1');
    });
    expect(screen.queryByTestId('category-chip-Ação')).not.toBeInTheDocument();
  });
});
