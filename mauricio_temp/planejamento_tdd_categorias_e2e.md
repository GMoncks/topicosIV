# Planejamento TDD — Categorias de Jogos, Filtro por Categorias e E2E Full-Stack (Playwright)

Este plano estrutura, sob a metodologia **TDD (Red → Green → Refactor)**, a implementação da classificação de jogos por categoria, do filtro por categorias no MIST e de testes automatizados E2E com **Playwright executando contra toda a stack real** (Frontend Nginx + API Gateway + 6 microsserviços FastAPI).

---

## 1. Diagnóstico do Estado Atual da Codebase

| Camada | Estado Atual | Lacunas / Problemas Identificados |
| :--- | :--- | :--- |
| **Backend (`store-service`)** | O modelo `services/store-service/app/models/game.py` já possui `category` e `tags`. O endpoint `GET /games` (`routes.py`) já filtra por `category` única via `ilike`. | • Sem taxonomia canônica/validação de categorias.<br>• Sem endpoint `GET /games/categories` com contagem de jogos.<br>• Sem suporte a múltiplas categorias ou normalização de acentos (`acao` → `Ação`).<br>• Sem classificador automático de categorias (`CategoryClassifier`) nem reconciliação na `seed_games()`. |
| **Gateway (`gateway`)** | `gateway/app/main.py` roteia `/api/games`, `/api/games/{path:path}` e `/api/store/{path:path}`. | • Garantir precedência de `/games/categories` antes de `/games/{game_id}` no `store-service` e cobertura de testes de proxy no Gateway. |
| **Frontend (`frontend`)** | `frontend/src/pages/Store.tsx` renderiza os cards via `GameCard.tsx`. | • **Bug**: `mapApiToGameItem` fixa `category: 'JOGO'` hardcoded, ignorando `apiGame.category`.<br>• **Tipagem**: `frontend/src/types/index.ts` tem mojibake (`'EXPANSÃƒO'`) e mistura tipo de item com gênero.<br>• **UI**: Não existe barra/filtro por categorias na Loja nem na Biblioteca. |
| **Testes E2E (`Playwright`)** | `frontend/playwright.config.ts` e `frontend/e2e/*.spec.ts`. | • Todos os testes atuais (ex.: `store.spec.ts`) **mockam a API com `page.route(...)`**.<br>• `playwright.config.ts` tem linha duplicada (`testDir`) e roda apenas `npm run dev` sem integrar os microsserviços reais. |

---

## 2. Decisões Arquiteturais

1. **Taxonomia Canônica de Categorias**:
   - Padronizar um conjunto fechado e consistente de categorias no `store-service` (com `name`, `slug` e mapeamento de palavras-chave/tags):
     `Ação`, `RPG`, `Aventura`, `Estratégia`, `Simulação`, `Terror`, `Tiro`, `Corrida`, `Casual`, `Quebra-Cabeça`.
   - Revisar a classificação dos 25 títulos em `services/store-service/app/db/seed.py` (ex.: classificar *Portal 2* como `Quebra-Cabeça` e garantir coerência entre `category` e `tags`).
2. **Classificação Automática + Manual**:
   - Criar `CategoryClassifier` em `services/store-service/app/services/category_classifier.py` que classifica jogos com base em regras determinísticas ponderadas (`tags`, `title`, `description`) quando a categoria não é informada ou para auditar/reclassificar o catálogo.
   - Expor endpoint `PATCH /store/games/{game_id}/category` (autenticado) e validação via schema Pydantic.
3. **Filtro por Categorias (Backend + Frontend)**:
   - Backend: `GET /games/categories` retornando `[{ "name": "RPG", "slug": "rpg", "count": 6 }, ...]` e `GET /games?category=RPG,Ação` com suporte a múltiplas categorias e normalização (case-insensitive e sem acentos).
   - Frontend: componente reutilizável `CategoryFilterBar` na Loja (combinável com busca textual, abas `destaques`/`promotions`/`wishlist` e paginação) e filtro rápido por categoria na Biblioteca.
4. **E2E Full-Stack Real (Sem Mocks de API)**:
   - Criar `docker-compose.e2e.yml` (override isolado com bancos SQLite efêmeros em memória/tmpfs, sem `cloudflared`, subindo `auth`, `store`, `library`, `social`, `market`, `ugc`, `gateway` e `frontend`).
   - Configurar projeto `fullstack` no `playwright.config.ts` apontando para `http://127.0.0.1:3000` (Nginx → Gateway → Microsserviços reais), preservando a suíte legada mockada separada até migração gradual.

---

## 3. Plano de Execução via TDD (Fases Incrementais)

Cada fase segue rigorosamente o ciclo **🔴 Red (escrever teste que falha) → 🟢 Green (implementar o mínimo para passar) → 🔵 Refactor (melhorar código mantendo testes verdes)**.

### Fase 1 — Taxonomia e Classificação de Jogos (`store-service`)

- **🔴 Red — Escrever testes primeiro** (`services/store-service/tests/test_categories.py`):
  - Validar que todos os jogos da `SEED_GAMES` possuem uma categoria pertencente à taxonomia oficial.
  - Testar `CategoryClassifier.classify(title, description, tags)` para cada categoria principal (incluindo desempate e fallback para `Casual`).
  - Testar idempotência e reconciliação de categoria no `seed_games()` quando um jogo já existe com categoria desatualizada/nula.
  - Testar `PATCH /store/games/{game_id}/category` (sucesso `200`, categoria inválida `422`, jogo inexistente `404`, sem autenticação `401`).
- **🟢 Green — Implementação**:
  - Criar `services/store-service/app/services/category_classifier.py` com enum `GameCategory` e classificador por pesos de tags/palavras-chave.
  - Atualizar `services/store-service/app/db/seed.py` com categorias padronizadas e reconciliação segura.
  - Adicionar schema `GameCategoryUpdate` em `schemas/game.py` e rota `PATCH /store/games/{game_id}/category` em `routes.py`.
- **🔵 Refactor**:
  - Centralizar normalização de strings (remoção de acentos / `unicodedata`) em utilitário compartilhado dentro do `store-service`.

### Fase 2 — Endpoint de Categorias e Filtro Avançado (`store-service` + `gateway`)

- **🔴 Red — Escrever testes primeiro**:
  - `services/store-service/tests/test_categories.py`:
    - `GET /games/categories` retorna lista ordenada de categorias com `name`, `slug` e `count > 0` (e soma dos `count` igual ao total de jogos).
    - `GET /games?category=RPG` retorna apenas jogos de RPG.
    - `GET /games?category=acao` (sem acento e minúsculo) retorna jogos de `Ação`.
    - `GET /games?category=RPG,Terror` retorna união das duas categorias.
    - Combinação de `category` + `search` + `min_price`/`max_price` + `sort_by`.
    - Categoria inexistente retorna `200` com lista vazia `[]`.
  - `gateway/tests/test_gateway.py`:
    - Testar proxy `GET /api/games/categories` → `store-service /games/categories`.
    - Testar proxy `GET /api/games?category=RPG,Ação` preservando query params com acentuação UTF-8.
- **🟢 Green — Implementação**:
  - Declarar `GET /games/categories` (e alias `/store/categories`) **antes** de `GET /games/{game_id}` em `routes.py`.
  - Evoluir `StoreService.list_games()` e adicionar `StoreService.list_categories()` em `store_service.py`.
  - Validar que `gateway/app/main.py` encaminha corretamente `/api/games/categories` e query strings.
- **🔵 Refactor**:
  - Garantir índices e consultas limpas sem N+1 no SQLAlchemy; verificar que testes antigos em `test_games.py` continuam 100% verdes.

### Fase 3 — UI de Classificação e Filtro por Categorias (`frontend`)

- **🔴 Red — Escrever testes primeiro (Vitest + React Testing Library)**:
  - `frontend/src/api/client.test.ts`: testar `storeApi.listCategories()` e `storeApi.listGames({ category: 'RPG' })`.
  - `frontend/src/components/GameCard.test.tsx`: validar que o card exibe a categoria real do jogo (`RPG`, `Ação`, `Terror`, etc.) com badge visível em vez de `'JOGO'`.
  - `frontend/src/components/CategoryFilterBar.test.tsx`: validar renderização da opção `"Todas"`, chips de categorias com contadores, clique para selecionar/alternar filtro, acessibilidade (`aria-pressed`), e botão `"Limpar filtros"`.
  - `frontend/src/pages/Store.test.tsx`: validar que selecionar uma categoria chama `storeApi.listGames({ category })`, atualiza o contador de jogos, reseta a paginação para página 1, e funciona em conjunto com `searchQuery` e abas (`destaques`, `promotions`, `wishlist`).
  - `frontend/src/pages/Library.test.tsx`: validar filtragem por categoria na Biblioteca do usuário.
- **🟢 Green — Implementação**:
  - Corrigir `GameItem` em `frontend/src/types/index.ts` (remover `'EXPANSÃƒO'`, tipar `category: string` e adicionar `CategorySummary`).
  - Adicionar `storeApi.listCategories()` em `frontend/src/api/client.ts`.
  - Criar `frontend/src/components/CategoryFilterBar.tsx` com estilização Tailwind consistente com o tema MIST (`brand-purple`, `brand-surface`, `brand-card`).
  - Atualizar `mapApiToGameItem` e integrar `CategoryFilterBar` em `Store.tsx`.
  - Aprimorar badges por categoria em `GameCard.tsx` e adicionar filtro rápido de categorias em `Library.tsx`.
- **🔵 Refactor**:
  - Extrair mapa de cores/ícones de categoria para `frontend/src/utils/categoryStyles.ts` para reutilização entre `GameCard`, `GameDetailModal`, `CategoryFilterBar` e `Library`.

### Fase 4 — Testes E2E Full-Stack com Playwright (Toda a Stack Real)

- **Infraestrutura E2E Full-Stack**:
  - Criar `docker-compose.e2e.yml` sobrescrevendo `docker-compose.yml`:
    - Usa volumes efêmeros/isolados (para não corromper dados locais de desenvolvimento).
    - Desabilita `cloudflared`.
    - Mantém `auth-service`, `store-service`, `library-service`, `social-service`, `market-service`, `ugc-service`, `gateway` e `frontend` (porta `3000`).
  - Criar script de pré-voo (`scripts/wait_for_stack.py` ou estender `scripts/smoke_health_check.py`) que aguarda `200 OK` no `/health` do Gateway e de todos os microsserviços + Frontend.
  - Atualizar `frontend/playwright.config.ts`:
    - Corrigir a duplicação da chave `testDir`.
    - Adicionar projeto `fullstack-chromium` apontando para `./e2e/fullstack` com `baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'` e `webServer` condicional (desativado quando `E2E_FULLSTACK=1`).
    - Adicionar script `"test:e2e:fullstack": "E2E_FULLSTACK=1 playwright test --project=fullstack-chromium"` no `package.json`.
- **🔴 Red — Escrever specs E2E Full-Stack primeiro** (`frontend/e2e/fullstack/`):
  1. `categories_filter.spec.ts` (foco da nova funcionalidade):
     - Carrega a Loja real (`/`) e verifica que os cards exibem categorias reais (`RPG`, `Ação`, `Terror`, etc.) — nunca `'JOGO'`.
     - Verifica que a barra de categorias é populada dinamicamente via `GET /api/games/categories` com contadores reais.
     - Filtra por `RPG` → valida que apenas títulos de RPG aparecem e que o contador coincide com o banco real.
     - Combina filtro de categoria (`Ação`) + busca textual (`Wolverine`) → valida resultado exato.
     - Limpa filtro (`Todas`) → restaura catálogo completo e paginação.
     - Combina aba `Promoções` + filtro de categoria → exibe somente jogos com desconto da categoria selecionada.
  2. `stack_journey.spec.ts` (cobertura de toda a stack sem mocks):
     - **Auth (`auth-service`)**: registro de usuário único (`e2e_user_<timestamp>`) + login + recarga de carteira.
     - **Store (`store-service`)**: filtrar por categoria, abrir detalhe do jogo, adicionar à wishlist e executar checkout real.
     - **Library (`library-service`)**: verificar jogo adquirido na Biblioteca, filtrar por categoria na Biblioteca, iniciar sessão/download.
     - **Social / Market / UGC (`social-service`, `market-service`, `ugc-service`)**: navegar pelas páginas reais, validar carregamento sem erros `5xx` ou `4xx` inesperados e checar saúde das integrações via Gateway.
- **🟢 Green — Execução contra a stack completa**:
  - Subir stack com `docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build`.
  - Executar healthcheck de prontidão e rodar `npm run test:e2e:fullstack`.
  - Corrigir eventuais problemas de integração real (CORS, CSP, headers, timeouts, rate-limit do gateway no registro de usuários E2E).
- **🔵 Refactor**:
  - Criar fixtures/helpers de teste em `frontend/e2e/fullstack/helpers.ts` (ex.: `registerFreshUser`, `assertNoConsoleOrServerErrors`) e derrubar o ambiente de forma limpa ao final (`docker compose ... down -v`).

### Fase 5 — Documentação de QA e Verificação Global

- Atualizar `TESTS.md` documentando os novos cenários (Unitários Backend, Gateway, Frontend Vitest e E2E Full-Stack Playwright).
- Executar toda a pirâmide de testes para garantir zero regressões:
  1. **Backend (`pytest`)**: `services/store-service/tests` e `gateway/tests`.
  2. **Frontend Unit (`vitest`)**: `cd frontend && npm run test:unit`.
  3. **Build TypeScript/Vite**: `cd frontend && npm run build`.
  4. **E2E Full-Stack (`playwright`)**: `docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build` → `cd frontend && npm run test:e2e:fullstack`.

---

## 4. Resumo de Arquivos Previstos

| Ação | Arquivo |
| :--- | :--- |
| **Criar** | `services/store-service/app/services/category_classifier.py` |
| **Criar** | `services/store-service/tests/test_categories.py` |
| **Editar** | `services/store-service/app/db/seed.py`, `app/schemas/game.py`, `app/services/store_service.py`, `app/api/routes.py` |
| **Editar** | `gateway/tests/test_gateway.py` |
| **Criar** | `frontend/src/components/CategoryFilterBar.tsx`, `frontend/src/components/CategoryFilterBar.test.tsx`, `frontend/src/utils/categoryStyles.ts` |
| **Editar** | `frontend/src/types/index.ts`, `frontend/src/api/client.ts`, `frontend/src/components/GameCard.tsx`, `frontend/src/pages/Store.tsx`, `frontend/src/pages/Library.tsx` + respectivos `.test.tsx` |
| **Criar** | `docker-compose.e2e.yml`, `frontend/e2e/fullstack/categories_filter.spec.ts`, `frontend/e2e/fullstack/stack_journey.spec.ts`, `frontend/e2e/fullstack/helpers.ts` |
| **Editar** | `frontend/playwright.config.ts`, `frontend/package.json`, `TESTS.md` |
