import { test, expect } from '@playwright/test';

const MOCK_GAMES = [
  {
    id: 1,
    title: 'Cyberpunk Odyssey 2088',
    price: 149.9,
    original_price: 199.9,
    discount_percentage: 25,
    tags: ['RPG', 'Sci-Fi', 'Mundo Aberto'],
    banner_url: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=80',
    description: 'Explore uma megalópole futurista cheia de intrigas e tecnologia.',
    release_date: '2026-09-01',
    developer: 'Mist Studios',
    publisher: 'Mist Studios',
    review_score: 9.2,
    category: 'RPG',
  },
  {
    id: 2,
    title: 'Chronicles of Eldoria',
    price: 199.9,
    original_price: 199.9,
    discount_percentage: 0,
    tags: ['RPG', 'Fantasia', 'Turnos'],
    banner_url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80',
    description: 'Uma jornada épica por reinos antigos e masmorras esquecidas.',
    release_date: '2026-08-15',
    developer: 'Arcane Forge',
    publisher: 'Arcane Forge',
    review_score: 9.5,
    category: 'RPG',
  },
  {
    id: 3,
    title: 'Aura of Legends: Wild Hunt',
    price: 89.9,
    original_price: 89.9,
    discount_percentage: 0,
    tags: ['Ação', 'Fantasia', 'Aventura'],
    banner_url: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?auto=format&fit=crop&w=600&q=80',
    description: 'Cace monstros lendários em florestas ancestrais e cavernas mágicas.',
    release_date: '2026-07-10',
    developer: 'Legends Interactive',
    publisher: 'Legends Interactive',
    review_score: 8.8,
    category: 'Ação',
  },
  {
    id: 4,
    title: 'Blade of the Shogun',
    price: 179.9,
    original_price: 229.9,
    discount_percentage: 22,
    tags: ['Ação', 'Hack and Slash', 'Samurai'],
    banner_url: 'https://images.unsplash.com/photo-1514539079130-25950c84af65?auto=format&fit=crop&w=600&q=80',
    description: 'Combate visceral de espadas no Japão feudal.',
    release_date: '2026-06-20',
    developer: 'Ronin Works',
    publisher: 'Ronin Works',
    review_score: 9.0,
    category: 'Ação',
  },
  {
    id: 5,
    title: 'Whispers in the Fog',
    price: 129.9,
    original_price: 129.9,
    discount_percentage: 0,
    tags: ['Terror', 'Sobrevivência', 'Psicológico'],
    banner_url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80',
    description: 'Sobreviva aos terrores ocultos em uma cidade tomada pela névoa.',
    release_date: '2026-05-05',
    developer: 'Nightmare Labs',
    publisher: 'Nightmare Labs',
    review_score: 8.7,
    category: 'Terror',
  },
  {
    id: 6,
    title: 'Orbital Colony Architect',
    price: 79.9,
    original_price: 99.9,
    discount_percentage: 20,
    tags: ['Simulação', 'Espaço', 'Ficção Científica'],
    banner_url: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=600&q=80',
    description: 'Construa e gerencie estações espaciais em órbita realista.',
    release_date: '2026-04-12',
    developer: 'Frontier Wave',
    publisher: 'Frontier Wave',
    review_score: 8.5,
    category: 'Simulação',
  },
];

const MOCK_CATEGORIES = [
  { category: 'RPG', count: 2 },
  { category: 'Ação', count: 2 },
  { category: 'Terror', count: 1 },
  { category: 'Simulação', count: 1 },
];

test.describe('Filtro por Categorias da Loja (Phase 5 — TDD Cycle 5)', () => {
  test.beforeEach(async ({ page }) => {
    // Mocks auxiliares da página inicial da Loja (curadoria, tendências, busca global)
    await page.route('**/api/store/recommendations*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/store/trends/top-sellers*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/store/trends/trending*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/search*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ games: [], users: [], groups: [] }),
      });
    });

    // Rota genérica de jogos com filtragem dinâmica por category e search
    await page.route('**/api/games*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/api/games/categories')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(MOCK_CATEGORIES),
        });
        return;
      }

      const categoryParam = url.searchParams.get('category')?.trim().toLowerCase();
      const searchParam = url.searchParams.get('search')?.trim().toLowerCase();

      let filtered = [...MOCK_GAMES];
      if (categoryParam) {
        filtered = filtered.filter((g) => g.category.toLowerCase() === categoryParam);
      }
      if (searchParam) {
        filtered = filtered.filter(
          (g) =>
            g.title.toLowerCase().includes(searchParam) ||
            g.description.toLowerCase().includes(searchParam) ||
            g.publisher.toLowerCase().includes(searchParam)
        );
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(filtered),
      });
    });

    // Rota dedicada de categorias (registrada depois para maior prioridade no Playwright)
    await page.route('**/api/games/categories', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_CATEGORIES),
      });
    });
  });

  test('E2E-CAT-01 — exibe barra de filtro com categorias e contagens vindas da API', async ({ page }) => {
    await page.goto('/');

    const filterBar = page.getByTestId('category-filter-bar');
    await expect(filterBar).toBeVisible();

    const todosChip = page.getByTestId('category-chip-todos');
    await expect(todosChip).toBeVisible();
    await expect(todosChip).toContainText('Todos');
    await expect(todosChip).toContainText('6');
    await expect(todosChip).toHaveAttribute('aria-pressed', 'true');

    for (const { category, count } of MOCK_CATEGORIES) {
      const chip = page.getByTestId(`category-chip-${category}`);
      await expect(chip).toBeVisible();
      await expect(chip).toContainText(category);
      await expect(chip).toContainText(String(count));
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
    }
  });

  test('E2E-CAT-02 — clicar em "RPG" exibe somente jogos da categoria RPG no grid', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Cyberpunk Odyssey 2088')).toBeVisible();
    await expect(page.getByText('Aura of Legends: Wild Hunt')).toBeVisible();

    const rpgChip = page.getByTestId('category-chip-RPG');
    await rpgChip.click();

    await expect(rpgChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('category-chip-todos')).toHaveAttribute('aria-pressed', 'false');

    // Somente os 2 jogos RPG permanecem visíveis
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toBeVisible();
    await expect(page.getByText('Chronicles of Eldoria')).toBeVisible();
    await expect(page.getByText('Aura of Legends: Wild Hunt')).toHaveCount(0);
    await expect(page.getByText('Blade of the Shogun')).toHaveCount(0);
    await expect(page.getByText('Whispers in the Fog')).toHaveCount(0);
    await expect(page.getByText('Orbital Colony Architect')).toHaveCount(0);
  });

  test('E2E-CAT-03 — clicar em "Todos" restaura o catálogo completo', async ({ page }) => {
    await page.goto('/');

    // Filtra primeiro por Terror
    const terrorChip = page.getByTestId('category-chip-Terror');
    await terrorChip.click();
    await expect(page.getByText('Whispers in the Fog')).toBeVisible();
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toHaveCount(0);

    // Restaura clicando em "Todos"
    const todosChip = page.getByTestId('category-chip-todos');
    await todosChip.click();

    await expect(todosChip).toHaveAttribute('aria-pressed', 'true');
    await expect(terrorChip).toHaveAttribute('aria-pressed', 'false');

    for (const game of MOCK_GAMES) {
      await expect(page.getByText(game.title)).toBeVisible();
    }
  });

  test('E2E-CAT-04 — categoria sem jogos na resposta exibe o estado vazio com o nome da categoria', async ({ page }) => {
    // Sobrescreve GET /api/games?category=Terror para retornar lista vazia
    await page.route('**/api/games*', async (route) => {
      const url = new URL(route.request().url());
      const categoryParam = url.searchParams.get('category')?.trim().toLowerCase();
      if (categoryParam === 'terror') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_GAMES),
      });
    });

    await page.goto('/');

    const terrorChip = page.getByTestId('category-chip-Terror');
    await expect(terrorChip).toBeVisible();
    await terrorChip.click();

    await expect(page.getByText('Nenhum título encontrado na categoria "Terror".')).toBeVisible();
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toHaveCount(0);
  });

  test('E2E-CAT-05 — filtro por categoria funciona em combinação com a busca global', async ({ page }) => {
    await page.goto('/');

    // Seleciona categoria RPG (2 jogos: Cyberpunk Odyssey 2088 e Chronicles of Eldoria)
    await page.getByTestId('category-chip-RPG').click();
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toBeVisible();
    await expect(page.getByText('Chronicles of Eldoria')).toBeVisible();

    // Digita busca global no Header para estreitar para apenas 1 RPG
    const searchInput = page.getByPlaceholder('Buscar jogos, pessoas, grupos...');
    await searchInput.fill('Eldoria');

    await expect(page.getByText('Chronicles of Eldoria')).toBeVisible();
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toHaveCount(0);
    await expect(page.getByText('Aura of Legends: Wild Hunt')).toHaveCount(0);
  });

  test('E2E-CAT-06 — badge de categoria no card corresponde ao filtro ativo', async ({ page }) => {
    await page.goto('/');

    // Filtra por RPG e verifica que os cards exibem o badge "RPG"
    await page.getByTestId('category-chip-RPG').click();
    await expect(page.getByText('Cyberpunk Odyssey 2088')).toBeVisible();

    const badgesRpg = page.getByTestId('game-card-category');
    await expect(badgesRpg).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(badgesRpg.nth(i)).toHaveText('RPG');
    }

    // Troca o filtro para Ação e verifica que os badges exibem "Ação"
    await page.getByTestId('category-chip-Ação').click();
    await expect(page.getByText('Aura of Legends: Wild Hunt')).toBeVisible();

    const badgesAcao = page.getByTestId('game-card-category');
    await expect(badgesAcao).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(badgesAcao.nth(i)).toHaveText('Ação');
    }
  });
});
