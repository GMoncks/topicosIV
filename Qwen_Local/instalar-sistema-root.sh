#!/usr/bin/env bash
# ==============================================================================
# INSTALADOR DE SISTEMA E COMPILACAO CUDA — SERVIDOR LLM DELL G15
# Execute com: sudo ./deploy/instalar-sistema-root.sh
# ==============================================================================

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
    echo -e "${RED}Erro: execute este script com sudo:${NC}"
    echo "  sudo $0"
    exit 1
fi

REAL_USER="${SUDO_USER:-gabriel-torres}"
REAL_UID=$(id -u "$REAL_USER")
REAL_GID=$(id -g "$REAL_USER")
REAL_HOME=$(getent passwd "$REAL_USER" | cut -d: -f6)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_DIR="$PROJECT_DIR/llama-cpp-turboquant"

SSD_UUID="DECCE21ACCE1ECA9"
MOUNT_POINT="/mnt/ssd_dados"
AUTOMOUNT_DIR="/run/media/${REAL_USER}/${SSD_UUID}"

echo -e "${YELLOW}${BOLD}======================================================================${NC}"
echo -e "${YELLOW}${BOLD}   CONFIGURACAO DO SERVIDOR LLM — QWEN 35B + LLAMA-CPP-TURBOQUANT     ${NC}"
echo -e "${YELLOW}${BOLD}======================================================================${NC}"
echo -e "Usuario detectado : ${CYAN}${REAL_USER}${NC} (UID=${REAL_UID})"
echo -e "Pasta do projeto  : ${CYAN}${PROJECT_DIR}${NC}"

# 0. Verifica se ha download ativo do modelo antes de mexer no ponto de montagem do SSD
if pgrep -f "Qwen3.6-35B-A3B-UD-Q4_K_M.gguf" >/dev/null 2>&1; then
    echo -e "${RED}${BOLD}ATENCAO: O download do modelo Qwen3.6-35B ainda esta em andamento!${NC}"
    echo "Aguarde a conclusao do download antes de executar este instalador para nao interromper a gravacao no SSD."
    exit 1
fi

# 1. Pacotes de sistema, compiladores CUDA 12.4 + GCC 13, SSH, mDNS e Monitores
echo -e "\n${CYAN}${BOLD}[1/7] Instalando pacotes de sistema, SSH, mDNS, CUDA Toolkit e Monitores...${NC}"
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y \
    openssh-server \
    avahi-daemon \
    avahi-utils \
    power-profiles-daemon \
    build-essential \
    cmake \
    pkg-config \
    libssl-dev \
    libcurl4-openssl-dev \
    gcc-13 \
    g++-13 \
    nvidia-cuda-toolkit \
    nvtop \
    btop \
    lm-sensors \
    curl \
    git \
    openssl

# 2. Montagem segura do SSD secundario NTFS em /mnt/ssd_dados via /etc/fstab
echo -e "\n${CYAN}${BOLD}[2/7] Configurando montagem permanente e segura do SSD em ${MOUNT_POINT}...${NC}"
mkdir -p "$MOUNT_POINT"

if ! grep -q "$SSD_UUID" /etc/fstab; then
    cp /etc/fstab "/etc/fstab.bak.$(date +%Y%m%d_%H%M%S)"
    cat >> /etc/fstab <<EOF

# SSD Secundario NVMe (Modelos LLM GGUF — compativel com Dual-Boot Windows)
UUID=${SSD_UUID}  ${MOUNT_POINT}  ntfs3  rw,nofail,windows_names,uid=${REAL_UID},gid=${REAL_GID},umask=022,iocharset=utf8  0  0
EOF
    echo -e "${GREEN}✔ Entrada adicionada em /etc/fstab (backup salvo).${NC}"
else
    echo -e "${GREEN}✔ UUID ${SSD_UUID} ja consta em /etc/fstab.${NC}"
fi

if mountpoint -q "$AUTOMOUNT_DIR" 2>/dev/null; then
    echo "Desmontando automount temporario do GNOME (${AUTOMOUNT_DIR})..."
    sync
    umount "$AUTOMOUNT_DIR" 2>/dev/null || umount -l "$AUTOMOUNT_DIR"
fi

systemctl daemon-reload
mount -a

mkdir -p "${MOUNT_POINT}/LLM_Models"
chown "${REAL_USER}:${REAL_USER}" "${MOUNT_POINT}/LLM_Models" || true
echo -e "${GREEN}✔ SSD montado com sucesso em ${MOUNT_POINT}/LLM_Models!${NC}"

# 3. Regra de tampa fechada na tomada + Polkit para atalhos dinamicos de performance
echo -e "\n${CYAN}${BOLD}[3/7] Configurando comportamento de tampa na tomada e atalhos de energia...${NC}"
mkdir -p /etc/systemd/logind.conf.d
install -m 0644 "$SCRIPT_DIR/99-llm-server-lid.conf" /etc/systemd/logind.conf.d/99-llm-server-lid.conf
# SIGHUP recarrega o logind sem derrubar a sessao grafica atual!
systemctl kill -s HUP systemd-logind || true

mkdir -p /etc/polkit-1/rules.d
install -m 0644 "$SCRIPT_DIR/49-llm-powerprofiles.rules" /etc/polkit-1/rules.d/49-llm-powerprofiles.rules
systemctl restart polkit || true
systemctl enable --now power-profiles-daemon || true

# 4. Arquivo de ambiente /etc/llama35b.env com chave de API forte
echo -e "\n${CYAN}${BOLD}[4/7] Configurando credenciais e parametros em /etc/llama35b.env...${NC}"
if [ -f /etc/llama35b.env ]; then
    EXISTING_KEY=$(awk -F= '/^LLAMA_API_KEY=/ {print $2}' /etc/llama35b.env)
else
    EXISTING_KEY=""
fi
API_KEY="${EXISTING_KEY:-llm-g15-$(openssl rand -hex 20)}"

cat > /etc/llama35b.env <<EOF
# Credenciais e Parametros Operacionais do Servidor LLM (llama35b.service)
LLAMA_API_KEY=${API_KEY}
MODEL_PATH=${MOUNT_POINT}/LLM_Models/Qwen3.6-35B-A3B-UD-Q4_K_M.gguf
HOST=0.0.0.0
PORT=8080
THREADS=10
THREADS_BATCH=16
N_GPU_LAYERS=99
N_CPU_MOE=35
CTX_SIZE=65536
CACHE_TYPE_K=turbo4
CACHE_TYPE_V=turbo3
REASONING_FORMAT=deepseek
MIN_FREE_RAM_KB=18000000
EOF
chown "root:${REAL_USER}" /etc/llama35b.env
chmod 0640 /etc/llama35b.env
echo -e "${GREEN}✔ /etc/llama35b.env protegido (root:${REAL_USER}, 0640).${NC}"

# 5. Rede: SSH, mDNS (.local) e Firewall UFW restrito a sub-rede local
echo -e "\n${CYAN}${BOLD}[5/7] Ativando SSH, mDNS ($(hostname).local) e regras de Firewall UFW...${NC}"
systemctl enable --now ssh
systemctl enable --now avahi-daemon

ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment 'SSH Servidor LLM LAN'
ufw allow from 192.168.0.0/24 to any port 8080 proto tcp comment 'API llama-server LAN'
ufw allow from 192.168.0.0/24 to any port 5353 proto udp comment 'mDNS Avahi LAN'
ufw reload || true

# 6. Compilacao local otimizada do llama-cpp-turboquant (CUDA sm_86 + AVX-VNNI)
echo -e "\n${CYAN}${BOLD}[6/7] Compilando TheTom/llama-cpp-turboquant (CUDA RTX 3050 sm_86 + i5-13450HX)...${NC}"
if [ ! -d "$REPO_DIR" ]; then
    echo -e "${RED}Erro: Repositorio nao encontrado em ${REPO_DIR}${NC}"
    exit 1
fi

NPROC=$(nproc)
BUILD_JOBS=$(( NPROC > 2 ? NPROC - 2 : NPROC ))

sudo -u "$REAL_USER" cmake -S "$REPO_DIR" -B "$REPO_DIR/build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DGGML_CUDA=ON \
    -DCMAKE_CUDA_ARCHITECTURES=86 \
    -DCMAKE_CUDA_HOST_COMPILER=/usr/bin/g++-13 \
    -DCMAKE_C_COMPILER=/usr/bin/gcc-13 \
    -DCMAKE_CXX_COMPILER=/usr/bin/g++-13 \
    -DGGML_NATIVE=ON \
    -DLLAMA_BUILD_TESTS=OFF \
    -DLLAMA_BUILD_EXAMPLES=OFF \
    -DLLAMA_BUILD_SERVER=ON

sudo -u "$REAL_USER" cmake --build "$REPO_DIR/build" --config Release -j "$BUILD_JOBS"

cmake --install "$REPO_DIR/build" --prefix /usr/local
ldconfig
echo -e "${GREEN}✔ Binarios llama-server e bibliotecas CUDA instalados em /usr/local!${NC}"

# 7. Instalacao dos utilitarios (llm-perf, llm-monitor, llm-control.sh) via symlinks e unidade systemd
echo -e "\n${CYAN}${BOLD}[7/7] Instalando atalhos globais (symlinks diretos) e servico systemd...${NC}"
chmod 0755 "$SCRIPT_DIR/llm-perf" "$SCRIPT_DIR/llm-monitor" "$SCRIPT_DIR/llm-control.sh"
ln -sf "$SCRIPT_DIR/llm-perf" /usr/local/bin/llm-perf
ln -sf "$SCRIPT_DIR/llm-monitor" /usr/local/bin/llm-monitor
ln -sf "$SCRIPT_DIR/llm-control.sh" "${REAL_HOME}/llm-control.sh"
chown -h "${REAL_USER}:${REAL_USER}" "${REAL_HOME}/llm-control.sh"
ln -sf "$SCRIPT_DIR/llm-control.sh" /usr/local/bin/llm-control

sed "s/User=gabriel-torres/User=${REAL_USER}/g; s/Group=gabriel-torres/Group=${REAL_USER}/g; s|/home/gabriel-torres|${REAL_HOME}|g" \
    "$SCRIPT_DIR/llama35b.service" > /etc/systemd/system/llama35b.service
chmod 0644 /etc/systemd/system/llama35b.service

systemctl daemon-reload
# Garante explicitamente que NAO inicie junto com o boot grafico!
systemctl disable llama35b.service >/dev/null 2>&1 || true

echo -e "\n${GREEN}${BOLD}======================================================================${NC}"
echo -e "${GREEN}${BOLD}              INSTALACAO CONCLUIDA COM SUCESSO! ✔                     ${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
echo -e "  • Endereco SSH (Windows) : ${CYAN}ssh ${REAL_USER}@$(hostname).local${NC}"
echo -e "  • API OpenAI / WebUI     : ${CYAN}http://$(hostname).local:8080${NC}"
echo -e "  • Chave de API gerada    : ${YELLOW}${BOLD}${API_KEY}${NC}"
echo -e "  • Painel Principal       : ${BOLD}~/llm-control.sh${NC} (ou comando ${BOLD}llm-control${NC})"
echo -e "  • Monitor ao Vivo        : ${BOLD}llm-monitor${NC}"
echo -e "  • Atalho de Performance  : ${BOLD}llm-perf max${NC} | ${BOLD}llm-perf bal${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
