# Regras do Projeto MIST

## Diretriz Mandatória de Rastreamento de Prompts

> **IMPORTANTE — REGRA DE PROJETO PERPÉTUA ATUALIZADA:**
> A cada novo prompt ou instrução do usuário em **qualquer conversa ou sessão de desenvolvimento** no projeto MIST, o agente de IA deve **obrigatoriamente registrar** TODOS os inputs (prompts/requisições do usuário) e outputs (respostas, decisões e conclusões da IA) em arquivos dentro do diretório **`local_ai_prompts/`**.
>
> **Arquivo individual por usuário GitHub (obrigatório):**
> - Para evitar conflitos de merge no Git, **cada usuário GitHub deve manter um arquivo próprio** dentro de `local_ai_prompts/` (ex.: `local_ai_prompts/<nome_do_usuario_github>`).
> - Cada usuário deve **somente modificar o próprio arquivo** — nunca editar, reescrever ou apagar arquivos de outros contribuidores.
> - Se o arquivo do usuário ainda não existir, ele deve ser criado na primeira sessão.
> - **Nomenclatura:** manter a convenção `local_ai_prompts/<username>`, **sem extensão** (sem `.md`), para manter consistência com os arquivos existentes no diretório. O identificador `local_ai_prompts/mkritli` refere-se **exclusivamente ao arquivo do usuário mkritli** na sessão.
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
