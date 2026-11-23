#!/usr/bin/env bash
# ==============================================================================
#  hataro-web — Ubuntu Production Update Script (Docker Compose + Cloudflare)
#  Pulls latest code, backs up SQLite (if used), builds image, runs migrations,
#  recreates containers, and verifies health + ffmpeg.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.yml"
ENV_FILE="${SCRIPT_DIR}/.env"
BACKUP_DIR="${SCRIPT_DIR}/backups"

BRANCH="master"
DO_PULL=true
LOCAL_BUILD=false
NO_CACHE=false
TUNNEL_MODE="auto" # auto | on | off

log()  { echo -e "\033[1;34m>>>\033[0m $*"; }
ok()   { echo -e "\033[1;32m[OK]\033[0m $*"; }
warn() { echo -e "\033[1;33m[!]\033[0m $*"; }
err()  { echo -e "\033[1;31m[ERR]\033[0m $*" >&2; }

usage() {
    cat <<EOF
Usage: $0 [options]

Options:
  --branch <name>   Git branch to pull (default: master)
  --no-pull         Skip git fetch/pull (deploy current working tree)
  --build           Build Docker image locally instead of pulling from GHCR
  --no-cache        Force local build without cache (implies --build)
  --with-tunnel     Force-enable the Dockerized cloudflared service
  --no-tunnel       Do not start the Dockerized cloudflared service
  -h, --help        Show this help message
EOF
    exit 0
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --branch)      BRANCH="${2:?Missing branch name}"; shift 2 ;;
        --no-pull)     DO_PULL=false; shift ;;
        --build)       LOCAL_BUILD=true; shift ;;
        --no-cache)    LOCAL_BUILD=true; NO_CACHE=true; shift ;;
        --with-tunnel) TUNNEL_MODE="on"; shift ;;
        --no-tunnel)   TUNNEL_MODE="off"; shift ;;
        -h|--help)     usage ;;
        *)             err "Unknown option: $1"; usage ;;
    esac
done

get_env() {
    local key="$1"
    local default="${2:-}"
    local val
    val="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- || true)"
    val="${val%\"}"
    val="${val#\"}"
    val="${val%\'}"
    val="${val#\'}"
    echo "${val:-$default}"
}

# 1. Preflight checks
if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
    err "Docker or 'docker compose' not found. Run ./setup-ubuntu.sh first."
    exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
    err "Missing ${ENV_FILE}. Copy .env.example or run ./setup-ubuntu.sh first."
    exit 1
fi

SECRET_KEY="$(get_env DJANGO_SECRET_KEY)"
if [[ -z "${SECRET_KEY}" || "${SECRET_KEY}" == *"replace-with"* || "${SECRET_KEY}" == *"thay-bang"* ]]; then
    err "DJANGO_SECRET_KEY in ${ENV_FILE} is empty or still uses the placeholder value."
    exit 1
fi

HOST_PORT="$(get_env HOST_PORT 8081)"
CF_TOKEN="$(get_env CLOUDFLARE_TUNNEL_TOKEN)"

COMPOSE_ARGS=(-f "${COMPOSE_FILE}" --env-file "${ENV_FILE}")
if [[ "${TUNNEL_MODE}" == "on" ]] || [[ "${TUNNEL_MODE}" == "auto" && -n "${CF_TOKEN}" ]]; then
    if [[ -z "${CF_TOKEN}" ]]; then
        err "--with-tunnel requested, but CLOUDFLARE_TUNNEL_TOKEN is empty in ${ENV_FILE}."
        exit 1
    fi
    COMPOSE_ARGS+=(--profile tunnel)
    TUNNEL_ACTIVE=true
else
    TUNNEL_ACTIVE=false
fi

# 2. Pull latest code
if [[ "${DO_PULL}" == true ]]; then
    log "Pulling latest code from origin/${BRANCH}..."
    cd "${REPO_ROOT}"
    if [[ -n "$(git status --porcelain)" ]]; then
        err "Working tree has uncommitted changes. Commit/stash them or re-run with --no-pull."
        exit 1
    fi
    git fetch origin "${BRANCH}"
    git checkout "${BRANCH}"
    git pull --ff-only origin "${BRANCH}"
    ok "Checked out $(git rev-parse --short HEAD)"
fi

# 3. Backup SQLite database (if container & /app/data/db.sqlite3 exist)
if docker ps -a --format '{{.Names}}' | grep -qx 'hataro-web-django'; then
    if docker exec hataro-web-django test -f /app/data/db.sqlite3 2>/dev/null; then
        mkdir -p "${BACKUP_DIR}"
        STAMP="$(date +%Y%m%d_%H%M%S)"
        BACKUP_FILE="${BACKUP_DIR}/db_${STAMP}.sqlite3"
        log "Backing up SQLite database to ${BACKUP_FILE}..."
        docker cp hataro-web-django:/app/data/db.sqlite3 "${BACKUP_FILE}"
        # Keep only the 7 most recent backups
        ls -1t "${BACKUP_DIR}"/db_*.sqlite3 2>/dev/null | tail -n +8 | xargs -r rm -f
        ok "Backup saved"
    fi
fi

# 4. Pull prebuilt GHCR image (default) or build locally (--build / --no-cache)
if [[ "${LOCAL_BUILD}" == true ]]; then
    log "Building Docker images locally..."
    BUILD_FLAGS=()
    if [[ "${NO_CACHE}" == true ]]; then
        BUILD_FLAGS+=(--no-cache --pull)
    fi
    docker compose "${COMPOSE_ARGS[@]}" build "${BUILD_FLAGS[@]}"
else
    GHCR_USER="$(get_env GHCR_USER)"
    GHCR_TOKEN="$(get_env GHCR_TOKEN)"
    if [[ -n "${GHCR_USER}" && -n "${GHCR_TOKEN}" ]]; then
        log "Logging in to ghcr.io as ${GHCR_USER}..."
        echo "${GHCR_TOKEN}" | docker login ghcr.io -u "${GHCR_USER}" --password-stdin >/dev/null
    fi
    log "Pulling latest Docker images from GHCR..."
    docker compose "${COMPOSE_ARGS[@]}" pull
fi

# 5. Run database migrations & seed tools
log "Running Django migrations..."
docker compose "${COMPOSE_ARGS[@]}" run --rm django python manage.py migrate --noinput

log "Seeding tools registry (non-destructive)..."
docker compose "${COMPOSE_ARGS[@]}" run --rm django sh -c "python manage.py seed_tools --no-flush 2>/dev/null || true"

# 6. Recreate & start stack
if [[ "${TUNNEL_ACTIVE}" == true ]]; then
    log "Starting django + nginx + cloudflared tunnel..."
else
    log "Starting django + nginx (host port 127.0.0.1:${HOST_PORT})..."
fi
docker compose "${COMPOSE_ARGS[@]}" up -d --remove-orphans

# 7. Health verification
log "Waiting for http://127.0.0.1:${HOST_PORT}/robots.txt ..."
READY=false
for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null "http://127.0.0.1:${HOST_PORT}/robots.txt"; then
        READY=true
        break
    fi
    sleep 1
done

if [[ "${READY}" != true ]]; then
    err "Health check failed after 30s! Recent Nginx & Django logs:"
    docker compose "${COMPOSE_ARGS[@]}" logs --tail 30 nginx django
    exit 1
fi
ok "HTTP health check passed (200 OK)"

if docker exec hataro-web-django ffmpeg -version >/dev/null 2>&1; then
    ok "ffmpeg verified inside django container"
else
    warn "ffmpeg not found in django container — 1080p+ video merging will be disabled"
fi

# 8. Cleanup dangling images
docker image prune -f >/dev/null 2>&1 || true

echo ""
docker compose "${COMPOSE_ARGS[@]}" ps
ok "Production update complete!"
