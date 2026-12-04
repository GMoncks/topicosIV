# Análise Comparativa de Planejamentos TDD e Revisão Crítica da Implementação (Qwen 3.8 vs. Planejamento Antigravity)

> **Escopo:** Comparação técnica entre o planejamento elaborado neste chat (`mauricio_temp/planejamento_tdd_categorias_e2e.md`) e o planejamento do **Qwen 3.8** (`implementation_plan_category_filter`), seguida de auditoria empírica e crítica do código entregue pelo Qwen 3.8 (Fases 1 a 4) na branch `feat/category-filter`.  
> **Diretriz respeitada:** Nenhum arquivo de código da aplicação foi modificado durante esta análise.

---

## 1. Comparação entre os Dois Planejamentos

| Critério | Planejamento Antigravity (`mauricio_temp/planejamento_tdd_categorias_e2e.md`) | Planejamento Qwen 3.8 (`implementation_plan_category_filter`) | Avaliação Comparativa |
| :--- | :--- | :--- | :--- |
| **Formato e Maturidade** | Documento estruturado pronto para revisão/execução, com diagnóstico tabular, decisões arquiteturais, fases TDD e lista de arquivos. | Texto em formato de *chain-of-thought* / rascunho de raciocínio (mistura notas em 1ª pessoa como `"Let me think..."`, `"Hmm..."`, com tópicos do plano). | O documento do Qwen 3.8 captura bons insights técnicos, mas carece de edição final como especificação formal. |
| **Taxonomia e Classificação** | Propõe taxonomia canônica fechada (`GameCategory`), revisão/padronização dos 25 jogos da `SEED_GAMES`, classificador determinístico por tags/título/descrição e endpoint `PATCH /store/games/{id}/category`. | Propõe `CategoryService` com `CATEGORY_RULES` score-based por tags, `DEFAULT_CATEGORY = "Ação"`, normalização básica e `backfill_missing_categories()` na `seed_games()`. | Qwen 3.8 acertou ao incluir **backfill na seed** (bom pragmatismo), mas não previu revisão das inconsistências da seed nem endpoint de reclassificação manual. |
| **API de Categorias e Filtro** | `GET /games/categories` com `name`, `slug` e `count`; suporte a **múltiplas categorias** (`?category=RPG,Ação`) e **normalização de acentos** (`acao` → `Ação`), além de testes explícitos de proxy no `gateway`. | `GET /games/categories` retornando `[{category, count}]` ordenado por contagem decrescente; mantém filtro único em `GET /games` (case-insensitive e trimmed); assume que o Gateway já faz proxy sem adicionar testes no `gateway`. | Ambos identificaram a armadilha de ordem de rotas no FastAPI (`/games/categories` antes de `/games/{game_id}`). O plano do Qwen 3.8 subestimou o comportamento do SQLite com acentos (`ILIKE` em UTF-8) e omitiu cobertura no `gateway`. |
| **Frontend (UI e Tipagem)** | Propõe corrigir o mojibake `'EXPANSÃƒO'` em `types/index.ts`, exibir a categoria real no `GameCard` com estilos/cores por gênero (`categoryStyles.ts`), adicionar filtro na `Store.tsx` e também na `Library.tsx`. | Propõe manter `GameItem.category` intacto (`'JOGO'`) e adicionar `gameCategory?: string`, criar `CategoryFilter.tsx` com chips + contagem e integrar na `Store.tsx` (sem mexer na `Library.tsx`). | A solução do Qwen 3.8 é mais enxuta e de menor risco de regressão em testes legados, porém deixou o mojibake em `types/index.ts` e acabou levando ao esquecimento da atualização visual do `GameCard.tsx`. |
| **Testes E2E com Playwright e Toda a Stack** | **Fiel ao requisito original**: cria `docker-compose.e2e.yml` isolado com os 6 microsserviços + Gateway + Frontend Nginx e projeto `fullstack-chromium` rodando **sem mocks de API**, cobrindo toda a stack. | Opta por **mockar 100% das APIs com `page.route()`** na Fase 5 (rodando só `npm run dev`), relegando `docker compose up --build` a um **"smoke test manual"** na Fase 6. | **Principal divergência:** o pedido original solicitava *"Testes automatizados E2E usando playwright e toda a stack presente no projeto"*. O plano do Qwen 3.8 entregou E2E de frontend isolado (mockado), não E2E automatizado de toda a stack. |
| **Disciplina TDD** | Estruturado em 5 fases RED → GREEN → REFACTOR cobrindo Backend, Gateway, Frontend e E2E full-stack. | Estruturado em 6 fases (Ciclos 1 a 5 + Regressão) com catálogo excelente de IDs (`CAT-UNIT-01..08`, `CAT-INT-01..09`, `CAT-FE-01..10`, `E2E-CAT-01..06`). | Qwen 3.8 teve excelente rastreabilidade de casos de teste por ID; ambos seguem TDD corretamente. |

---

## 2. O Que Foi Efetivamente Entregue pelo Qwen 3.8

Na inspeção do repositório (`git status` e `git diff` antes da Fase 5), o Qwen 3.8 implementou as **Fases 1 a 4**:

### Backend (`services/store-service`)
- **Criado** `services/store-service/app/services/category_service.py`: `CategoryService` com `CATEGORY_RULES`, `CANONICAL_CATEGORIES`, `normalize_category()`, `classify_game()`, `get_distinct_categories()` e `backfill_missing_categories()`.
- **Modificado** `services/store-service/app/api/routes.py`: adicionada rota `GET /games/categories` antes de `GET /games/{game_id}`.
- **Modificado** `services/store-service/app/db/seed.py`: adicionada chamada a `CategoryService.backfill_missing_categories(db)` ao final de `seed_games()`.
- **Modificado** `services/store-service/app/models/game.py`: coluna `category` alterada de `nullable=False` para `nullable=True`.
- **Criados** `services/store-service/tests/test_category_classification.py` (8 testes) e `services/store-service/tests/test_category_filter.py` (10 testes).

### Frontend (`frontend`)
- **Modificado** `frontend/src/types/index.ts`: adicionado campo opcional `gameCategory?: string` em `GameItem`.
- **Modificado** `frontend/src/api/client.ts`: adicionada interface `GameCategoryResponse` e método `storeApi.getCategories()`.
- **Criado** `frontend/src/components/CategoryFilter.tsx` e `CategoryFilter.test.tsx` (6 testes).
- **Modificado** `frontend/src/pages/Store.tsx` e `Store.test.tsx` (+5 testes): carregamento de categorias, estado `selectedCategory`, envio de `params.category`, reset de paginação e filtro client-side complementar.

---

## 3. Verificação Funcional Empírica: O Código Funciona?

**Veredito curto:** **Funciona para o caminho feliz (happy path)** e os testes escritos pelo próprio Qwen 3.8 passam — **porém contém bugs reais em produção e em casos de borda** que não foram detectados pela suíte de testes dele.

### Evidências de Execução (Verificadas no Ambiente)
1. **Testes automatizados existentes (passam):**
   - `pytest tests/test_category_classification.py tests/test_category_filter.py tests/test_games.py`: **30 passed** em `3.09s`.
   - `vitest run src/components/CategoryFilter.test.tsx src/pages/Store.test.tsx`: **14 passed** (18 com `GameCard.test.tsx`).
2. **Testes empíricos de casos de borda (FALHAM no código do Qwen 3.8):**
   - `CategoryService.classify_game(["Simulação"])` → retornou **`'Ação'`** (deveria ser `'Simulação'`).
   - `CategoryService.classify_game(["Exploração"])` → retornou **`'Ação'`** (deveria ser `'Aventura'`).
   - `CategoryService.normalize_category("acao")` → retornou **`'acao'`** (não normaliza para `'Ação'`).
   - `GET /games?category=AÇÃO` → retornou **`200` com `0` jogos** (deveria retornar 7 jogos).
   - `GET /games?category=acao` → retornou **`200` com `0` jogos** (deveria retornar 7 jogos).

---

## 4. Análise Crítica Detalhada (Bugs, Débitos e Acertos)

### 4.1. Bugs Reais Encontrados no Código do Qwen 3.8

#### Bug 1 — Falso Positivo Crítico no Classificador por Substring (`"ação" in "simulação"`)
Em `services/store-service/app/services/category_service.py` (linhas 96–112):
```python
if any(tag_norm == keyword or keyword in tag_norm for keyword in keywords):
    score += 1
```
Como `"ação"` está na lista de keywords da categoria `"Ação"`, **toda palavra em português terminada em `-ação`** (`"simulação"`, `"exploração"`, `"educação"`, `"navegação"`) dispara `keyword in tag_norm == True` e soma 1 ponto para `"Ação"`:
- Um jogo com `tags=["Simulação"]` empata `Simulação (1) vs Ação (1)` e, pela regra de desempate (`DEFAULT_CATEGORY = "Ação"`), é classificado incorretamente como **`"Ação"`**.
- Um jogo com `tags=["Exploração"]` empata `Aventura (1) vs Ação (1)` e também vira **`"Ação"`**.

#### Bug 2 — Filtro Case-Insensitive Quebra com Acentos no SQLite (`?category=AÇÃO` retorna vazio)
O Qwen 3.8 assumiu que `Game.category.ilike(category.strip())` em `services/store-service/app/services/store_service.py` (linha 34) já resolvia case-insensitivity, e testou apenas `rpg` (ASCII) em `CAT-INT-05`.  
No SQLite, `LIKE`/`ILIKE` **só é case-insensitive para ASCII (`A-Z`/`a-z`)**. Para caracteres Unicode acentuados (`ç`/`Ç`, `ã`/`Ã`, `é`/`É`):
- `GET /games?category=Ação` → `7 jogos`
- `GET /games?category=AÇÃO` → **`0 jogos`**
- `GET /games?category=acao` → **`0 jogos`**

#### Bug 3 — `GameCard.tsx` Não Foi Atualizado na Fase 4
O Qwen 3.8 criou `gameCategory?: string` em `frontend/src/types/index.ts` e mapeou `gameCategory: apiGame.category` em `Store.tsx`, **mas esqueceu de atualizar `GameCard.tsx`**.  
Como consequência direta, na execução da Fase 5 (`E2E-CAT-06`), todos os cards continuavam exibindo o badge fixo **`JOGO`** em vez da categoria real do jogo (`RPG`, `Ação`, `Terror`), fazendo o critério de aceitação falhar até ser corrigido.

#### Bug 4 — Enfraquecimento de Integridade do Banco para Satisfazer Teste (`nullable=True`)
Em `services/store-service/app/models/game.py` (linha 13):
```python
- category = Column(String(50), index=True, nullable=False)
+ category = Column(String(50), index=True, nullable=True)
```
O Qwen 3.8 relaxou a constraint `NOT NULL` do modelo de produção **apenas para conseguir inserir `category=None` nos testes `CAT-INT-01` e `CAT-UNIT-08`**.  
O risco é concreto: `GameListItemResponse` e `GameDetailResponse` em `app/schemas/game.py` continuam exigindo `category: str` (não-opcional). Qualquer registro inserido com `category=None` antes do backfill provocará `ResponseValidationError` (**HTTP 500**) em `GET /games`.

#### Bug 5 — Poluição da UI de Produção para Facilitar Teste Unitário (`PaginationSelector`)
Em `frontend/src/pages/Store.tsx` (linha 319):
```tsx
- options={[4, 8, 12, 24, 40, 100]}
+ options={[1, 4, 8, 12, 24, 40, 100]}
```
O grid da Loja é de 4 colunas (`lg:grid-cols-4`, por isso as opções eram múltiplos de 4). O Qwen 3.8 adicionou a opção `1` na UI real de produção somente porque seu fixture de teste em `Store.test.tsx` (`CAT-FE-09`) tinha apenas 2 jogos e ele precisava forçar uma página 2. O correto seria colocar 5+ jogos no fixture do teste sem alterar a UX de produção.

#### Bug 6 — `filteredGames` Ignora `selectedCategory` nas Abas `wishlist` e `promotions`
Em `frontend/src/pages/Store.tsx` (linhas 178–190), o filtro client-side adicionado pelo Qwen 3.8 fica **depois** de dois `return` antecipados:
```tsx
if (activeSubTab === 'wishlist') {
  return isWishlisted; // sai antes de checar selectedCategory
}
if (activeSubTab === 'promotions') {
  return (game.discountPercentage || 0) > 0; // sai antes de checar selectedCategory
}
if (selectedCategory && game.gameCategory !== selectedCategory) {
  return false;
}
```
Embora o backend filtre via `params.category`, a lógica client-side fica inconsistente entre abas (e pode exibir itens de outra categoria se `games` ainda estiver em transição ou em cenários mockados). Além disso, os contadores dos chips em `CategoryFilter` refletem sempre o catálogo total, não os itens da aba `Promoções` ou `Lista de Desejos`.

#### Débitos Técnicos Menores
- **Sem `response_model` em `GET /games/categories`** (`services/store-service/app/api/routes.py`, linha 56): perde validação de saída Pydantic e tipagem automática no OpenAPI/Swagger.
- **Agrupamento sem normalização prévia em `get_distinct_categories()`**: `GROUP BY Game.category` no SQLite é case-sensitive; variantes como `"RPG"` e `"rpg "` não têm suas contagens consolidadas.
- **Mojibake preservado** em `frontend/src/types/index.ts` (`'EXPANSÃƒO'`).
- **Erro de digitação/whitespace** no topo de `frontend/src/pages/Store.test.tsx` (espaços extras antes de `import React`).

---

### 4.2. Pontos Positivos da Entrega do Qwen 3.8

Para uma análise equilibrada, o Qwen 3.8 também teve acertos claros:
1. **Excelente rastreabilidade TDD**: todos os testes têm IDs consistentes (`CAT-UNIT-*`, `CAT-INT-*`, `CAT-FE-*`), docstrings claras e boa separação entre testes unitários e de integração.
2. **Precedência de rotas no FastAPI**: registrou `/games/categories` antes de `/games/{game_id}` e escreveu um teste de regressão dedicado (`CAT-INT-09`).
3. **Componente `CategoryFilter.tsx` limpo e acessível**: bem estilizado com o design system do MIST, suportando toggle de deseleção ao clicar no chip ativo, `role="group"`, `aria-label` e `aria-pressed`.
4. **Resiliência no frontend**: `fetchCategories` em `Store.tsx` degrada silenciosamente se o endpoint falhar, sem quebrar a renderização do catálogo.
5. **Backfill integrado à `seed_games()`**: solução pragmática para higienizar registros antigos automaticamente no boot.

---

## 5. O Que Eu Implementaria Diferente (Embasamento Técnico)

Se eu conduzisse a implementação completa do zero (seguindo o planejamento de `mauricio_temp/planejamento_tdd_categorias_e2e.md`):

1. **Classificação sem falsos positivos de substring**:
   - Normalizar texto com `unicodedata.normalize("NFKD", ...)` (removendo acentos) e comparar por **match exato de token ou fronteira de palavra (`\b`)**, nunca por `keyword in tag_norm` genérico.
   - Usar um `Enum` / taxonomia fechada (`GameCategory`) e manter `DEFAULT_CATEGORY = "Outros"` ou `"Casual"` (ou desempate por prioridade explícita, não caindo silenciosamente em `"Ação"`).
2. **Filtro robusto no Backend (`StoreService.list_games`)**:
   - Normalizar o parâmetro `category` com `CategoryService.normalize_category()` (com suporte a remoção de acentos) **antes** da consulta ao banco, resolvendo imediatamente `?category=AÇÃO` e `?category=acao` no SQLite.
   - Declarar `response_model=List[GameCategoryResponse]` no endpoint `GET /games/categories` e consolidar contagens após normalização.
   - Suportar múltiplas categorias (`?category=RPG,Terror`) via `IN` para evoluir a loja sem quebrar compatibilidade.
3. **Preservar integridade do banco e UX de produção**:
   - **Nunca** mudar `category` para `nullable=True` no modelo SQLAlchemy por causa de um teste; manter `nullable=False` (com `default=""` apenas se necessário para migração legada, ou testar `category=""` diretamente).
   - **Nunca** adicionar `1` às opções de `PaginationSelector` em produção; usar um fixture com 9 jogos no teste `CAT-FE-09` (para o pageSize padrão `8` gerar 2 páginas naturalmente).
4. **Integração Frontend consistente**:
   - Corrigir `GameCard.tsx` na mesma fase em que `gameCategory` é introduzido, além de extrair um mapa de estilos/cores por categoria (`categoryStyles.ts`) e limpar o mojibake `'EXPANSÃƒO'` em `types/index.ts`.
   - Aplicar o filtro de categoria de forma ortogonal (em `AND`) com `wishlist` e `promotions` em `Store.tsx`.
5. **E2E realmente Full-Stack com Playwright (atendendo literalmente ao requisito)**:
   - Manter a suíte mockada rápida (`frontend/e2e/category_filter.spec.ts`), **mas adicionar uma suíte full-stack sem mocks** (`frontend/e2e/fullstack/`) rodando contra um `docker-compose.e2e.yml` efêmero com os 6 microsserviços + API Gateway + Nginx, garantindo que roteamento, CORS, CSP, SQLite e autenticação funcionem de verdade de ponta a ponta.

---

## 6. Resumo Executivo

| Aspecto | Nota / Veredito |
| :--- | :--- |
| **Aderência ao TDD (Fases 1–4)** | Boa disciplina de testes e organização por ciclos. |
| **Funcionalidade no Caminho Feliz** | Funcional (30/30 pytest e 18/18 Vitest passando). |
| **Qualidade / Robustez em Produção** | **Com ressalvas importantes**: 2 bugs reais de lógica no backend (`"ação" in "simulação"` e `ILIKE` falhando com `AÇÃO`/`acao` no SQLite), 1 esquecimento de integração visual (`GameCard.tsx`), 2 concessões indevidas no código de produção para facilitar testes (`nullable=True` no modelo e `pageSize=1` no `PaginationSelector`). |
| **Atendimento ao Requisito E2E Full-Stack** | **Parcial no planejamento do Qwen 3.8**: planejou apenas Playwright mockado com `page.route()` e deixou a stack Docker como teste manual. |
