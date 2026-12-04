# Plano Final de Implementação — Servidor Local `Qwen3.6-35B-A3B` (`UD-Q4_K_M` + `TurboQuant`)

> **Registro do Projeto:** Este documento registra o plano consolidado e aprovado em 07/11/2026 para configuração do notebook Dell G15 (Ubuntu 26.04.1 LTS, Intel Core i5-13450HX, 24 GB RAM DDR5, NVIDIA GeForce RTX 3050 6 GB VRAM) como servidor temporário de inferência LLM na rede local.

---

## 1. Resumo das Decisões Consolidadas

| Item | Definição Aprovada | Implementação Técnica |
| :--- | :--- | :--- |
| **Modelo e Quantização** | `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` (**20,61 GiB**, apenas texto/código, sem `mmproj`) | Download direto resumível para o SSD secundário sem *symlinks* nem caracteres inválidos no Windows. |
| **Motor de Inferência** | `TheTom/llama-cpp-turboquant` (branch `feature/turboquant-kv-cache`) | Compilado localmente com `CUDA` (`sm_86` RTX 3050) + `AVX2`/`AVX-VNNI` (`i5-13450HX`) + `g++-13`. |
| **Memória e Camadas** | `--n-gpu-layers 99` + `--n-cpu-moe 35` + `--no-mmap` + `--mlock` | ~5,5 GB na VRAM + ~15,4 GiB travados na RAM física, protegido por trava `ExecStartPre` (exige GNOME desligado / >= 17,5 GiB livres). |
| **Contexto e KV Cache** | Inicial `65536` (`64k`) com `-fa on -ctk turbo4 -ctv turbo3` | Escalável pelo painel (`64k` → `128k` → `192k` → `256k`) monitorando margem mínima de `200–250 MiB` de VRAM livre. |
| **Clientes Suportados** | IDE/Agentes (*tool-calling*) + WebUI nativa + API OpenAI | Flags `--jinja` e `--reasoning-format deepseek` ativas; porta `8080` protegida por `LLAMA_API_KEY`. |
| **Tampa e Energia (G15)** | Tampa fechada na tomada + tela apagada em 60s + **Performance Máxima** | Drop-in em `/etc/systemd/logind.conf.d/` + `power-profiles-daemon` com alternância dinâmica (*hot-swap*) entre **Performance** e **Balanced**. |
| **Monitor ao Vivo + Atalhos** | Painel unificado em tempo real + atalhos dinâmicos (`llm-monitor`, `llm-perf`) | Tela única atualizada a cada 2s com **todos** os sensores do PC + teclas rápidas `[P]`/`[B]` para trocar performance sem parar a LLM. |
| **Rede, Firewall e SSH** | Endereço fixo via **mDNS (`.local`)** + SSH por senha na LAN | `avahi-daemon` ativo + `ufw` restrito a `192.168.0.0/24` nas portas `22/tcp`, `8080/tcp` e `5353/udp` + guia para chave SSH e Tailscale. |

---

## 2. Especificação do "Monitor ao Vivo" e dos Atalhos de Performance

Ambos funcionam **100% dinamicamente em tempo de execução (*hot-swap*)** — podem ser usados antes, durante ou no meio da geração de tokens sem reiniciar o `llama-server` e sem recarregar o modelo:

### 2.1. Painel Unificado "Monitor ao Vivo" (Opção no `llm-control.sh` + comando direto `llm-monitor`)
Atualiza automaticamente a cada `2s` em uma única tela SSH, consolidando **todos os dados do PC**:
- **Energia e Sistema:** Perfil de energia atual (`PERFORMANCE MÁXIMA` ou `EQUILIBRADO`), Uptime, uso do SSD (`/mnt/ssd_dados` e `/`) e IPs ativos / status da rede.
- **CPU (`Intel i5-13450HX`):** Uso global `%`, Load Average, Frequência atual/máxima (`MHz` dos núcleos) e **Temperatura da CPU (`°C`)** via `lm-sensors` / zonas térmicas.
- **Memória Física e Swap:** Barra visual de **RAM Usada / Livre / Disponível (`GiB`)** e **Swap Usada** (com destaque verde em `0B` ou alerta amarelo se `> 0B`).
- **GPU (`NVIDIA RTX 3050 6 GB`):** Uso de GPU `%`, **VRAM Usada / Livre / Total (`MiB`)** com indicador de segurança para aumento de contexto (`>= 250 MiB livres`), **Temperatura da GPU (`°C`)**, **Consumo (`W / 80W`)**, Clocks (`MHz`) e P-State (`P0`–`P8`).
- **Telemetria da LLM (`llama35b`):** Status HTTP `/health` (`ONLINE` / `CARREGANDO` / `OFFLINE`), `CTX_SIZE` e `N_CPU_MOE` atuais, e as **últimas velocidades reais medidas** (`prompt eval: XX.X tokens/s` e `generation: XX.X tokens/s`) lidas do log do serviço.
- **Barra de Teclas Rápidas Interativas no Rodapé (sem precisar sair do monitor):**
  - `[P]` Ativar **Performance Máxima** imediatamente
  - `[B]` Ativar **Equilibrado (Balanced)** imediatamente
  - `[N]` Abrir gráfico detalhado da GPU (`nvtop`)
  - `[T]` Abrir gráfico detalhado da CPU/Processos (`btop`)
  - `[Q]` Voltar ao menu principal

### 2.2. Atalhos Rápidos de Performance (Menu + Linha de Comando + Monitor)
1. **No boot do Modo Servidor:** aplica automaticamente **Performance Máxima** (`sudo powerprofilesctl set performance` + `EEP=performance` + `nvidia-smi -pm 1`). Ao desligar a LLM, retorna automaticamente para **Equilibrado (`balanced`)**.
2. **Durante o uso (dinâmico):** você poderá alternar a qualquer instante de 3 formas:
   - Apertando `[P]` ou `[B]` direto na tela do **Monitor ao Vivo**;
   - Pela opção **"Alternar Perfil de Performance (Máxima ↔ Equilibrada)"** no menu do `~/llm-control.sh`;
   - Ou digitando direto em qualquer terminal SSH: `llm-perf max`, `llm-perf bal` ou `llm-perf status` (instalados em `/usr/local/bin/` para funcionarem de qualquer pasta).

---

## 3. Arquitetura de Diretórios e Arquivos

- **Na partição Linux `ext4` (`/`):**
  - `/home/gabriel-torres/Documentos/ECP/Desafios_de_IA/Local_Qwen35BQ4/llama-cpp-turboquant/` — código-fonte e build CMake/CUDA.
  - `/home/gabriel-torres/Documentos/ECP/Desafios_de_IA/Local_Qwen35BQ4/deploy/` — cópia versionada de todos os scripts e arquivos de configuração gerados.
  - `/usr/local/bin/llama-server`, `/usr/local/bin/llm-monitor` e `/usr/local/bin/llm-perf` — binário compilado e atalhos globais de monitoramento e performance.
  - `/etc/llama35b.env` (`chmod 600`) — chave `LLAMA_API_KEY` e variáveis ajustáveis (`CTX_SIZE`, `N_CPU_MOE`, `THREADS`).
  - `/etc/systemd/system/llama35b.service` — serviço sob demanda (**desabilitado no boot**).
  - `/etc/systemd/logind.conf.d/99-llm-server-lid.conf` — regra para ignorar tampa fechada quando conectado na fonte.
  - `/home/gabriel-torres/llm-control.sh` — painel interativo principal para uso via SSH.
- **No SSD Secundário `NTFS` (`nvme0n1p1` / `UUID=DECCE21ACCE1ECA9`):**
  - Ponto de montagem fixo: `/mnt/ssd_dados` via `/etc/fstab` (`ntfs3`, `rw,nofail,windows_names,uid=1000,gid=1000,umask=022,iocharset=utf8`).
  - `/mnt/ssd_dados/LLM_Models/Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` — visível no Windows como `D:\LLM_Models\...`, isolado de pastas do sistema Windows e 100% compatível com `chkdsk`.

---

## 4. Roteiro Passo a Passo de Execução

### Fase A — Preparação em Nível de Usuário (Executada pelo Agente)
1. Clonar a branch `feature/turboquant-kv-cache` de `TheTom/llama-cpp-turboquant` e auditar suporte à arquitetura `qwen35moe` (`Qwen3.6-35B-A3B`).
2. Gerar na pasta `deploy/` do projeto todos os arquivos revisáveis:
   - `llama35b.service`
   - `99-llm-server-lid.conf`
   - `llm-control.sh` (menu completo + Monitor ao Vivo embutido)
   - `llm-monitor` e `llm-perf` (atalhos diretos de terminal)
   - `instalar-sistema-root.sh` (script unificado para as ações `sudo`).
3. Criar a pasta `LLM_Models` no SSD e baixar `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` (`20,61 GiB`) via `curl -L -C -`, validando o tamanho final em bytes.

### Fase B — Instalação de Pacotes, Sistema e Compilação CUDA
1. Execução do script `sudo ./deploy/instalar-sistema-root.sh` no terminal (instala `openssh-server`, `avahi-daemon`, `power-profiles-daemon`, `build-essential`, `cmake`, `gcc-13`, `g++-13`, `nvidia-cuda-toolkit`, `nvtop`, `btop`, `lm-sensors`; configura `/etc/fstab` para `/mnt/ssd_dados`; cria `/etc/llama35b.env`; aplica regras de tampa e firewall `ufw`).
2. Compilação otimizada CMake/CUDA (`sm_86` + `AVX-VNNI`) e instalação final dos binários e atalhos (`llama-server`, `llm-monitor`, `llm-perf` e `llama35b.service` mantido `disabled` no boot).

### Fase C — Validação Final e Guia de Operação
1. Validar binários, atalhos `llm-perf` / `llm-monitor`, resolução mDNS (`.local`), regras `ufw` e montagem `/mnt/ssd_dados`.
2. Gerar `GUIA_OPERACAO_E_CONEXAO.md` na pasta do projeto com comandos prontos de conexão Windows, snippet para VS Code (`Continue`/`Cline`) e instruções futuras para chave SSH e Tailscale.
