#!/usr/bin/env bash
# ==============================================================================
#  hataro-web — One-time Ubuntu (22.04 / 24.04) production bootstrap
#  Installs Docker Engine + Compose plugin and prepares deploy/docker/.env
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
ENV_EXAMPLE="${SCRIPT_DIR}/.env.example"

log()  { echo -e "\033[1;34m>>>\033[0m $*"; }
ok()   { echo -e "\033[1;32m[OK]\033[0m $*"; }
warn() { echo -e "\033[1;33m[!]\033[0m $*"; }

if [[ "$(uname -s)" != "Linux" ]]; then
    echo "Error: this script is intended for Ubuntu Linux." >&2
    exit 1
fi

SUDO=""
if [[ "${EUID}" -ne 0 ]]; then
    SUDO="sudo"
fi

log "Installing base packages (git, curl, ca-certificates, openssl)..."
${SUDO} apt-get update -y
${SUDO} apt-get install -y --no-install-recommends \
    ca-certificates curl git gnupg lsb-release openssl

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    ok "Docker & Docker Compose plugin already installed ($(docker --version))"
else
    log "Installing Docker Engine + Docker Compose plugin from official Docker repo..."
    ${SUDO} install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
        | ${SUDO} gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    ${SUDO} chmod a+r /etc/apt/keyrings/docker.gpg

    # shellcheck disable=SC1091
    . /etc/os-release
    echo \
        "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
        | ${SUDO} tee /etc/apt/sources.list.d/docker.list >/dev/null

    ${SUDO} apt-get update -y
    ${SUDO} apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    ${SUDO} systemctl enable --now docker
    ok "Docker installed successfully"
fi

TARGET_USER="${SUDO_USER:-$USER}"
if [[ -n "${TARGET_USER}" && "${TARGET_USER}" != "root" ]]; then
    if ! id -nG "${TARGET_USER}" | grep -qw docker; then
        log "Adding '${TARGET_USER}' to docker group..."
        ${SUDO} usermod -aG docker "${TARGET_USER}"
        warn "Log out and back in (or run 'newgrp docker') for group changes to apply."
    fi
fi

if [[ ! -f "${ENV_FILE}" ]]; then
    log "Creating ${ENV_FILE} from .env.example..."
    cp "${ENV_EXAMPLE}" "${ENV_FILE}"
    SECRET="$(openssl rand -base64 48 | tr -d '\n/+=' | head -c 64)"
    sed -i "s|^DJANGO_SECRET_KEY=.*|DJANGO_SECRET_KEY=${SECRET}|" "${ENV_FILE}"
    chmod 600 "${ENV_FILE}"
    ok "Generated ${ENV_FILE} with a fresh 64-char DJANGO_SECRET_KEY"
else
    ok "${ENV_FILE} already exists — leaving it untouched"
fi

chmod +x "${SCRIPT_DIR}/update.sh" "${SCRIPT_DIR}/setup-ubuntu.sh"

cat <<EOF

====================================================================
 Bootstrap complete! Next steps:
   1. Edit ${ENV_FILE}
      - Verify DJANGO_ALLOWED_HOSTS & DATABASE_URL
      - (Optional) Set CLOUDFLARE_TUNNEL_TOKEN to run cloudflared in Docker
        and point Cloudflare Zero Trust hostnames to: http://nginx:80
        (Or keep host cloudflared pointing to: http://127.0.0.1:8081)
   2. Deploy / update production:
      ${SCRIPT_DIR}/update.sh
====================================================================
EOF
