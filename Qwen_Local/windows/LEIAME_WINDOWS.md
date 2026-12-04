# LLM local no Windows: Qwen3.6-35B-A3B

Guia de uso do Qwen local neste PC (RTX 5070 12 GB, 32 GB RAM, Windows 11).
É a versão Windows do servidor descrito em `../Implementation_Plan.md` e `../GUIA_OPERACAO_E_CONEXAO.md` (Dell G15).

> Todos os comandos abaixo rodam no **PowerShell, a partir da raiz do repositório** (`C:\dev\topicosIV`).
> Use sempre os arquivos `.bat`: eles já contornam a política de execução de scripts do Windows.

---

## 1. Uso diário

### Abrir o Qwen

```powershell
cd C:\dev\topicosIV
.\Qwen_Local\windows\iniciar-llm-windows.bat
```

- Abre uma janela chamada **"MIST - Qwen LLM"**, que é o servidor.
- O modelo leva cerca de 30 segundos para carregar. O script avisa quando estiver pronto (**LLM LOCAL ONLINE**).
- O terminal onde você rodou o comando pode ser fechado depois disso. **A janela "MIST - Qwen LLM" não pode**: fechar essa janela desliga o Qwen.

### Ver se está ligado

```powershell
curl.exe http://127.0.0.1:8080/health
```

`{"status":"ok"}` = ligado. Erro de conexão = desligado; abra de novo com o comando acima.

### Desligar (libera ~20 GB de RAM/VRAM)

```powershell
.\Qwen_Local\windows\iniciar-llm-windows.bat -Stop
```

Fechar a janela "MIST - Qwen LLM" tem o mesmo efeito.

### Subir junto com o MIST

```powershell
.\iniciar_mist_local.bat -WithLLM          # Qwen + todos os serviços do MIST
.\iniciar_mist_local.bat -Stop -WithLLM    # desliga tudo
```


---

## 2. Conversar com o Qwen

### No navegador (WebUI do llama.cpp)

1. Abra http://127.0.0.1:8080
2. Nas configurações da página, informe a API key (veja abaixo como obter).

### Obter a API key

```powershell
Get-Content .local\llm\api_key.txt
```

### No VS Code (agente de código: Continue, Cline ou Roo Code)

| Campo | Valor |
| :--- | :--- |
| Provider | `OpenAI Compatible` |
| Base URL | `http://127.0.0.1:8080/v1` |
| API Key | conteúdo de `.local\llm\api_key.txt` |
| Model ID | `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` |
| Context window | `65536` |

Exemplo para o `config.yaml` do Continue:

```yaml
name: Qwen Local Windows
version: 1.0.0
schema: v1
models:
  - name: Qwen3.6-35B-A3B (Windows local)
    provider: openai
    model: Qwen3.6-35B-A3B-UD-Q4_K_M.gguf
    apiBase: http://127.0.0.1:8080/v1
    apiKey: COLE_AQUI_O_CONTEUDO_DE_.local\llm\api_key.txt
    roles: [chat, edit, apply]
    capabilities: [tool_use]
```

### Por código (API OpenAI)

```powershell
$key = (Get-Content .local\llm\api_key.txt -Raw).Trim()
$body = '{"model":"Qwen3.6-35B-A3B-UD-Q4_K_M.gguf","messages":[{"role":"user","content":"Oi!"}]}'
Invoke-RestMethod http://127.0.0.1:8080/v1/chat/completions -Method Post -ContentType 'application/json' `
  -Headers @{ Authorization = "Bearer $key" } -Body $body | Select-Object -ExpandProperty choices
```

---

## 3. Opções do `iniciar-llm-windows.bat`

| Opção | Padrão | Para que serve |
| :--- | :--- | :--- |
| `-CtxSize` | `65536` | Tamanho do contexto (64k). `131072` = 128k, usa mais VRAM. |
| `-NCpuMoe` | `26` | Camadas de *experts* que ficam na RAM. Menor = mais rápido, usa mais VRAM. |
| `-Threads` | `6` | Threads de CPU (Ryzen 5 5600 = 6 núcleos). |
| `-Port` | `8080` | Porta HTTP. |
| `-BindHost` | `127.0.0.1` | `0.0.0.0` libera para outros PCs da rede (protegido pela API key). |
| `-Stop` | | Desliga o servidor. |

### Ajuste fino de VRAM (`-NCpuMoe`)

Cada camada de experts que volta para a GPU usa ~480 MiB de VRAM e deixa a geração mais rápida.
Com o Qwen ligado, rode `nvidia-smi`:

- **mais de 1 GiB livre** → desligue e suba com menos camadas na RAM: `-NCpuMoe 24`;
- **erro de memória CUDA** ao carregar → `-NCpuMoe 28` (ou `30`), ou reduza `-CtxSize`.

Medido com o padrão: VRAM 11,4 / 12,2 GB, geração ~40 tokens/s, prompt ~49 tokens/s.

---

## 4. Onde ficam os arquivos

Tudo fica **dentro do repositório**, na pasta `.local\` (ignorada pelo git, nunca vai para o GitHub):

| Caminho | Conteúdo | Tamanho |
| :--- | :--- | :--- |
| `.local\llm\models\Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` | modelo | 20,6 GB |
| `.local\llm\llama.cpp\` | `llama-server.exe` + runtime CUDA 13 | ~800 MB |
| `.local\llm\api_key.txt` | chave da API (`LLAMA_API_KEY`) | — |
| `.local\llm\llama-cpp-version.txt` | versão do llama.cpp instalada | — |
| `.local\run\mist_local_pids.json` | PIDs das janelas do `iniciar_mist_local.bat` | — |

Para apagar tudo da LLM: desligue o Qwen e apague a pasta `.local\llm`.

---

## 5. Instalar do zero (outro PC ou após apagar `.local\llm`)

```powershell
.\Qwen_Local\windows\instalar-llm-windows.bat
```

- Baixa a versão mais recente do llama.cpp oficial (build `win-cuda-13`, compatível com RTX 50xx).
- Baixa o modelo `unsloth/Qwen3.6-35B-A3B-GGUF` / `UD-Q4_K_M` (20,6 GB). **Se a internet cair, rode de novo: o download continua de onde parou.**
- Gera uma API key nova (se ainda não existir).

Opções: `-SkipModel` (só atualiza o llama.cpp), `-SkipLlamaCpp` (só baixa o modelo).

---

## 6. Problemas comuns

| Sintoma | Causa / solução |
| :--- | :--- |
| `não está assinado digitalmente` | Você rodou o `.ps1`. Use o `.bat`. |
| `LLM nao instalada` | Falta `.local\llm`. Rode o instalador (seção 5). |
| Janela abre e fecha / script diz que não respondeu | Veja a mensagem na janela "MIST - Qwen LLM". Falta de VRAM → aumente `-NCpuMoe`. |
| `401 Unauthorized` | API key ausente ou errada no cliente. |
| Porta 8080 ocupada | Outro programa usa a porta: `-Port 8081` (e ajuste a Base URL). |
| PC lento com o Qwen ligado | Normal: ele ocupa ~15 GB de RAM e quase toda a VRAM. Desligue com `-Stop` quando não usar. |

---

## 7. Diferenças em relação ao Dell G15

| Item | Dell G15 (Ubuntu) | Este PC (Windows) |
| :--- | :--- | :--- |
| GPU / RAM | RTX 3050 6 GB / 24 GB | RTX 5070 12 GB / 32 GB |
| Modelo | `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` (20,6 GiB) | o mesmo |
| Motor | fork `llama-cpp-turboquant` compilado | llama.cpp oficial, build `win-cuda-13` |
| KV cache | `-ctk turbo4 -ctv turbo3` | `-ctk q8_0 -ctv q8_0` (TurboQuant só existe no fork) |
| Experts na RAM | `--n-cpu-moe 35` | `--n-cpu-moe 26` (mais VRAM → mais camadas na GPU) |
| Memória | `--no-mmap --mlock` | `--load-mode none` (novo nome do `--no-mmap`; `--mlock` exige privilégio especial no Windows) |
| Serviço | systemd `llama35b.service` + `llm-control` | janela "MIST - Qwen LLM" + `iniciar-llm-windows.bat` |
| Rede | `0.0.0.0:8080` + ufw na LAN | `127.0.0.1:8080` (só esta máquina) |
| Template | `--jinja --reasoning-format deepseek` | o mesmo |

Por que não WSL: o WSL 2 precisa da virtualização (SVM) ligada na BIOS, e neste PC ela está desligada.
Se um dia for ligada, o mesmo modelo e os mesmos parâmetros funcionam no WSL com o build Linux do llama.cpp.
