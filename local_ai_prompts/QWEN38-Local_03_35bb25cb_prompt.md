# Local AI Prompts — Log (QWEN38-Local)

- **Identificador:** `QWEN38-Local`
- **Session ID:** `35bb25cb-abd8-4979-a7c3-1b45222fd36f`
- **Modelo:** Qwen 3.8 27B (PCAD Tupi)
- **Data de Criação:** 2026-12-04 00:54:50 UTC
- **Título:** To prevent Git merge conflicts, each GitHub user must maintain a separate file within this direct...
- **Total de Prompts (Turnos):** 7

---

## Prompt #1 (QWEN38-Local)
> Update the project guidelines to enforce the following rule:
> All inputs (user requests/prompts) and outputs (AI responses, decisions, and conclusions) from every chat session must be saved in files within the local_ai_prompts directory.
> To prevent Git merge conflicts, each GitHub user must maintain a separate file within this directory. Each user should only modify their own file, ensuring that changes made by different contributors do not conflict with one another.

---

## Output #1 (QWEN38-Local)

I've reviewed the project. Here's what I found and my proposed plan:

## Current State

The prompt-tracking rule currently lives in **three places**, and they're inconsistent:

1. **`topicosIV/AGENTS.md`** (the canonical guidelines file, referenced by `CLAUDE.md`) — mandates appending everything to a **single shared file** `local_ai_prompts/G15_LLM`. This is exactly the setup that causes Git merge conflicts.
2. **`topicosIV/GEMINI.md`** — still contains the **old, discontinued** rule (log to `prompts/<user_dayth>.md`).
3. **`topicosIV/README.md`** (section 6, "Rastreamento Perpétuo de Prompts") — also still documents the old `prompts/` pattern.

The `local_ai_prompts/` directory exists and currently contains only `G15_LLM`.

## Proposed Changes

### 1. `topicosIV/AGENTS.md` — replace the tracking directive

Replace the "single file" rule with the new per-user rule (keeping the project's Portuguese style and the existing entry format):

```markdown topicosIV/AGENTS.md
# Regras do Projeto MIST

## Diretriz Mandatória de Rastreamento de Prompts

> **IMPORTANTE — REGRA DE PROJETO PERPÉTUA ATUALIZADA:**
> A cada novo prompt ou instrução do usuário em **qualquer conversa ou sessão de desenvolvimento** no projeto MIST, o agente de IA deve **obrigatoriamente registrar** TODOS os inputs (prompts/requisições do usuário) e outputs (respostas, decisões e conclusões da IA) em arquivos dentro do diretório **`local_ai_prompts/`**.
>
> **Arquivo individual por usuário GitHub (obrigatório):**
> - Para evitar conflitos de merge no Git, **cada usuário GitHub deve manter um arquivo próprio** dentro de `local_ai_prompts/` (ex.: `local_ai_prompts/<nome_do_usuario_github>`).
> - Cada usuário deve **somente modificar o próprio arquivo** — nunca editar, reescrever ou apagar arquivos de outros contribuidores.
> - Se o arquivo do usuário ainda não existir, ele deve ser criado na primeira sessão.
>
> **Formato de registro:**
> - O arquivo deve ser **sempre appending** com novos prompts e respostas, **NUNCA reescrevendo** o conteúdo existente.
> - Cada entrada deve ser separada por uma linha divisória (`---`).
> - Cada entrada deve conter:
>   - O prompt exato de entrada fornecido pelo usuário.
>   - As decisões arquiteturais e técnicas tomadas.
>   - O resumo das saídas geradas e modificações realizadas no código/documentação.
>
> **A pasta `prompts/` com o padrão `<user_dayth>.md` foi DESCONTINUADA. Nenhum arquivo mais deve ser criado ou atualizado nesse local.**
```

### 2. `topicosIV/GEMINI.md` — align with the new rule

```markdown topicosIV/GEMINI.md
# Regras de Desenvolvimento do Projeto MIST

## Rastreamento de Prompts e Modificações

> **REGRA GERAL:**
> Após qualquer prompt executado pelo usuário dentro do ecossistema do projeto MIST, registre o prompt de entrada e o resumo consolidado das saídas/modificações em um **arquivo individual por usuário GitHub** dentro do diretório `local_ai_prompts/` (ex.: `local_ai_prompts/<nome_do_usuario_github>`).
> Cada usuário deve **somente modificar o próprio arquivo** (sempre em modo append), garantindo que as alterações de diferentes contribuidores não gerem conflitos de merge no Git.
> Caso seja a primeira execução na máquina ou haja mudança de desenvolvedor, valide o identificador do usuário ativo e crie o arquivo correspondente se ainda não existir.
>
> **A pasta `prompts/` com o padrão `<user_dayth>.md` foi DESCONTINUADA.**
```

### 3. `topicosIV/README.md` — update section 6

```markdown topicosIV/README.md
## 6. Rastreamento Perpétuo de Prompts

O histórico e decisões técnicas de cada instrução são registrados incrementalmente no diretório [`local_ai_prompts/`](./local_ai_prompts/), em um **arquivo individual por usuário GitHub** (ex.: `local_ai_prompts/<nome_do_usuario_github>`). Cada usuário modifica apenas o próprio arquivo (sempre em modo append), garantindo que as alterações de diferentes contribuidores não gerem conflitos de merge no Git.
O histórico consolidado das etapas iniciais está preservado em [`prompts/legacy_prompts.md`](./prompts/legacy_prompts.md).
```

## Notes / Decisions

- **`local_ai_prompts/G15_LLM`** will be left untouched — it's the existing log and will simply be treated as the file of the user who created it. No migration/renaming is planned (renaming could itself cause a merge conflict).
- `CLAUDE.md` needs no change since it just references `AGENTS.md`.
- The old `prompts/` directory is kept only as historical archive (referenced by `legacy_prompts.md`), consistent with the existing "DESCONTINUADA" note.

Would you like me to proceed with these changes? If so, please switch to Agent mode so I can apply them.

> **Ferramentas acionadas no turno (15 chamadas):** `ls, read_file, grep_search`

---

## Prompt #2 (QWEN38-Local)
> yes, please, proceed with those changes, the files should be markdown type.

---

## Output #2 (QWEN38-Local)

I'm ready to apply the changes, but I'm currently in **plan mode**, which only permits read-only operations — I can't write to files yet.

Please **switch to Agent mode** so I can make the edits. Once you do, I'll apply the three updates:

1. `topicosIV/AGENTS.md` — replace the single-file rule with the per-user rule
2. `topicosIV/GEMINI.md` — align with the new rule
3. `topicosIV/README.md` — update section 6

**On the markdown note:** All three files I'm editing are already Markdown (`.md`), so that requirement is satisfied as-is.

One quick clarification before I proceed: the existing log file is `local_ai_prompts/G15_LLM` (no extension). Do you want the per-user log files to also use a `.md` extension (e.g., `local_ai_prompts/<username>.md`)? If so, I'll bake that into the naming convention in the rule. Otherwise, I'll keep the convention as `local_ai_prompts/<username>` to match the existing file.

---

## Prompt #3 (QWEN38-Local)
> keep the conventio as local_ai_prompts/<username> to match the existing file. Only my file must be identified as 'local_ai_prompts/<nome_do_usuario_github>'.
> I changed to agent mode

---

## Output #3 (QWEN38-Local)

I'm now in agent mode. Let me apply the three changes, keeping the convention as `local_ai_prompts/<username>` (no extension) and using `local_ai_prompts/<nome_do_usuario_github>` as the placeholder for the user's own file.

Starting with `AGENTS.md`:

Now `GEMINI.md`:

> **Ferramentas acionadas no turno (2 chamadas):** `single_find_and_replace`

---

## Prompt #4 (QWEN38-Local)
> continue with the process, I rejected the gemini because it should not be changed

---

## Output #4 (QWEN38-Local)

Understood — I'll leave `GEMINI.md` unchanged. Continuing with the `README.md` section 6 update:

> **Ferramentas acionadas no turno (1 chamadas):** `single_find_and_replace`

---

## Prompt #5 (QWEN38-Local)
> The readme file do not needed to be changed as weel

---

## Output #5 (QWEN38-Local)

Understood — I'll leave `README.md` unchanged as well. Let me verify the final state of the only modified file, `AGENTS.md`:

Done. Here's the final state of the changes:

## Summary

**Modified:** `topicosIV/AGENTS.md` — the canonical project guidelines file (referenced by `CLAUDE.md`).

The tracking directive now enforces:
- **All inputs** (user prompts/requests) **and outputs** (AI responses, decisions, conclusions) from every chat session must be saved in files within `local_ai_prompts/`.
- **Per-user files:** Each GitHub user maintains their own file (`local_ai_prompts/<nome_do_usuario_github>`) to prevent Git merge conflicts.
- **Ownership rule:** Each user only modifies their own file — never edits, rewrites, or deletes others' files.
- **Append-only:** Files are always appended, never rewritten; entries separated by `---` with the exact prompt, decisions, and output summary.
- The old `prompts/<user_dayth>.md` pattern remains marked as discontinued.

**Left unchanged (per your instruction):**
- `topicosIV/GEMINI.md`
- `topicosIV/README.md`

The naming convention is kept as `local_ai_prompts/<username>` (no extension), matching the existing `G15_LLM` file.

> **Ferramentas acionadas no turno (1 chamadas):** `read_file`

---

## Prompt #6 (QWEN38-Local)
> add this rule as well: keep the conventio as local_ai_prompts/<username> to match the existing file. Only my file must be identified as 'local_ai_prompts/<nome_do_usuario_github>'.

---

## Output #6 (QWEN38-Local)

I've added the naming convention rule to `AGENTS.md`. Let me verify the final state:

The rule has been added. The `AGENTS.md` guidelines now include the naming convention as a new bullet under the per-user file section:

- **Nomenclatura:** keep the convention `local_ai_prompts/<username>`, **without extension** (no `.md`), to stay consistent with the existing files in the directory. The identifier `local_ai_prompts/<nome_do_usuario_github>` refers **exclusively to the file of the user currently working** in the session.

The complete rule set in `AGENTS.md` now covers:
1. All inputs (prompts) and outputs (responses, decisions, conclusions) saved in `local_ai_prompts/`
2. One file per GitHub user to prevent merge conflicts
3. Each user only modifies their own file
4. Naming convention: `local_ai_prompts/<username>` (no extension), with `<nome_do_usuario_github>` identifying only the working user's file
5. Append-only format with `---` separators

> **Ferramentas acionadas no turno (2 chamadas):** `single_find_and_replace, read_file`

---

## Prompt #7 (QWEN38-Local)
> change the rule from:
> O identificador `local_ai_prompts/<nome_do_usuario_github>` refere-se **exclusivamente ao arquivo do usuário que está trabalhando** na sessão.
> to
> O identificador `local_ai_prompts/mkritli` refere-se **exclusivamente ao arquivo do usuário mkritli ** na sessão.

---

## Output #7 (QWEN38-Local)

The rule has been updated in `AGENTS.md`. The naming convention bullet now reads:

> **Nomenclatura:** manter a convenção `local_ai_prompts/<username>`, **sem extensão** (sem `.md`), para manter consistência com os arquivos existentes no diretório. O identificador `local_ai_prompts/mkritli` refere-se **exclusivamente ao arquivo do usuário mkritli** na sessão.

So your file is now explicitly identified as `local_ai_prompts/mkritli`, while the general convention (`local_ai_prompts/<username>`, no extension) still applies to all other GitHub users.

> **Ferramentas acionadas no turno (2 chamadas):** `single_find_and_replace, read_file`
