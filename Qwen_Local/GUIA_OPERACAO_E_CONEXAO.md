# Guia de Operação e Conexão — Servidor LLM Dell G15 5530

Este guia resume a operação diária do seu Dell G15 como servidor temporário `Qwen3.6-35B-A3B` (`UD-Q4_K_M` + `TurboQuant`) a partir da sua máquina cliente Windows.

---

## 1. Rotina Diária de Uso (A partir do Notebook Windows)

1. **Ligue o Dell G15 conectado à fonte original (tomada)** e deixe iniciar na tela de login do Ubuntu (não precisa nem fazer login gráfico no G15; você já pode abaixar a tampa deixando uma pequena fresta ou sobre suporte ventilado).
2. No **Windows**, abra o **PowerShell** ou **Windows Terminal** e conecte via SSH usando o endereço fixo mDNS:
   ```powershell
   ssh gabriel-torres@gabriel-t-G15-5530.local
   ```
   *(Caso esteja em uma rede que bloqueie mDNS, use o IP local exibido na opção `8` do painel, ex: `192.168.0.130`).*
3. Inicie o painel de controle:
   ```bash
   llm-control
   ```
   *(ou `./llm-control.sh`)*
4. Escolha a opção **`1) Iniciar Modo Servidor Completo`**:
   - O script desliga o GNOME Desktop (liberando ~5,5 GiB de RAM), configura apagamento da tela física em 60s, ativa **Performance Máxima**, carrega os **20,61 GiB** na RAM/VRAM (`--no-mmap` + `--mlock`) e avisa assim que o endpoint `/health` responder `HTTP 200`.
5. **Ao terminar o trabalho:** no mesmo menu `llm-control`, escolha:
   - **`2)`** para apenas encerrar a LLM e liberar RAM/VRAM;
   - **`7)`** para voltar a usar o Desktop gráfico do Linux no G15;
   - **`9)`** para reiniciar (entrar no Windows pelo GRUB); ou
   - **`10)`** para desligar o G15.

---

## 2. Monitoramento Paralelo Completo ("Monitor ao Vivo") e Atalhos de Performance

Enquanto estiver usando a LLM no VS Code ou no navegador, abra uma **segunda aba do PowerShell no Windows** conectada via SSH ao G15 e rode:

```bash
llm-monitor
```

### O que o `llm-monitor` mostra em tempo real (a cada 2s):
- **Energia e Coolers Dell G15:** Perfil ativo (`PERFORMANCE MÁXIMA` ou `EQUILIBRADO`), status da tomada/bateria e rotação real em **RPM das duas ventoinhas (`CPU Fan` e `GPU Fan`)**;
- **CPU (`i5-13450HX`):** Uso `%`, *Load Average*, Clocks (`MHz`) e temperatura do processador (`°C`);
- **RAM DDR5 e SODIMM:** Uso/Disponibilidade em `MiB`, garantia de **`Swap = 0 MiB`** e temperatura individual dos dois pentes DDR5 (`SODIMM1` e `SODIMM2`);
- **GPU (`RTX 3050 6 GB`):** Uso `%`, **VRAM Usada/Livre (`MiB`)**, diagnóstico automático de folga para aumento de contexto, temperatura (`°C`), consumo (`W / 80W`) e P-State;
- **Discos NVMe, Rede e Velocidade da LLM:** Espaço livre, temperaturas dos 2 SSDs NVMe e velocidade real em **`tokens/s`** (*Prompt Eval* e *Geração*).

### Atalhos Dinâmicos em Tempo Real (*Hot-Swap*, sem reiniciar a LLM):
Dentro da tela do `llm-monitor`:
- Pressione **`P`** → Ativa **Performance Máxima** instantaneamente;
- Pressione **`B`** → Ativa **Equilibrado (Balanced)** instantaneamente (reduz calor e ventoinha sem interromper a resposta atual);
- Pressione **`N`** → Abre o gráfico detalhado da GPU (`nvtop`);
- Pressione **`T`** → Abre o gráfico detalhado de CPU/Processos (`btop`);
- Pressione **`L`** → Acompanha os logs do `llama-server` ao vivo;
- Pressione **`Q`** → Sai do monitor.

Ou diretamente em qualquer terminal SSH:
```bash
llm-perf max      # Performance Maxima
llm-perf bal      # Equilibrado (Balanced)
llm-perf toggle   # Alterna entre Maxima e Equilibrado
llm-perf status   # Mostra o estado atual
```

---

## 3. Como Testar e Escalar o Contexto (`64k` → `128k` → `192k` → `256k`)

O `llama-server` pré-aloca todo o KV Cache na VRAM no momento em que inicia:
1. Com a LLM rodando em `64k` (`65536`), observe a linha **`Diagnóstico CTX`** no `llm-monitor`.
2. Se sobrarem **mais de `350 MiB` livres** de VRAM e o Swap estiver em `0 MiB`, abra o `llm-control` → opção **`5) Ajustar Tamanho de Contexto`** e suba um degrau (`131072` → `196608` → `262144`), aceitando reiniciar o serviço.
3. **Regra de ouro:** mantenha sempre pelo menos **`200 a 250 MiB` livres** na RTX 3050 após carregar. Caso queira chegar a `256k` e falte ~100–200 MiB de VRAM, use a sub-opção `5` para mudar `N_CPU_MOE` de `35` para `36` (devolve 1 camada de especialistas para a RAM e libera ~480 MiB de VRAM!).

---

## 4. Conectando Clientes na Máquina Windows

Consulte sua chave gerada (`LLAMA_API_KEY`) rodando `llm-control` → opção **`8`**.

### 4.1. Interface Web Nativa (Navegador no Windows)
Acesse: `http://gabriel-t-G15-5530.local:8080` e informe a `LLAMA_API_KEY` nas configurações da página.

### 4.2. Extensão `Continue` no VS Code (`config.yaml`)
```yaml
name: Local G15 Qwen 35B
version: 1.0.0
schema: v1
models:
  - name: Qwen3.6-35B-A3B (G15 Local)
    provider: openai
    model: Qwen3.6-35B-A3B-UD-Q4_K_M.gguf
    apiBase: http://gabriel-t-G15-5530.local:8080/v1
    apiKey: COLE_SUA_LLAMA_API_KEY_AQUI
    roles:
      - chat
      - edit
      - apply
    capabilities:
      - tool_use
```

### 4.3. Extensões `Cline` / `Roo Code` no VS Code
- **API Provider:** `OpenAI Compatible`
- **Base URL:** `http://gabriel-t-G15-5530.local:8080/v1`
- **API Key:** `<sua_LLAMA_API_KEY>`
- **Model ID:** `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf`

---

## 5. Configurações Opcionais Futuras

### 5.1. Login SSH sem senha (Chave Pública `ed25519` no Windows)
No **PowerShell do Windows**:
```powershell
ssh-keygen -t ed25519 -C "cliente-windows"
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh gabriel-torres@gabriel-t-G15-5530.local "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

### 5.2. Ativar Tailscale no futuro (Acesso criptografado de qualquer rede)
1. No G15: `curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`
2. No G15 (liberar no firewall):
   ```bash
   sudo ufw allow in on tailscale0 to any port 22 proto tcp
   sudo ufw allow in on tailscale0 to any port 8080 proto tcp
   ```
3. Instale o Tailscale no Windows com a mesma conta e conecte usando o IP `100.x.y.z` do G15!

### 5.3. Dica Dual-Boot Windows (Caso o SSD NTFS fique somente-leitura)
Se algum dia o Windows hibernar o SSD secundário via *Inicialização Rápida*, abra o PowerShell como **Administrador** no Windows uma única vez e desative a hibernação híbrida:
```powershell
powercfg /h off
```
