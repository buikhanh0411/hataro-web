#!/usr/bin/env bash
# ============================================================
#  hataro-web deploy script — Podman rootless, Fedora Server
#  Moi web = 1 pod, port host 8081 -> Nginx container.
#  Cloudflare Tunnel chi can tro kaizan.io.vn vao localhost:8081
# ============================================================
set -euo pipefail

POD="hataro-web"
HOST_PORT="${HOST_PORT:-8081}"
NGINX_IMG="hataro-web-nginx"
DJANGO_IMG="hataro-web-django"
VOL="${POD}-data"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

usage() { echo "Usage: $0 {build|start|stop|logs|ps}"; exit 1; }

build() {
    echo ">>> [1/2] Build Django image"
    podman build -t "$DJANGO_IMG" -f django/Dockerfile "$ROOT"

    echo ">>> [2/2] Build Nginx image (React static)"
    podman build -t "$NGINX_IMG" -f nginx/Dockerfile "$ROOT"
    echo ">>> Build done"
}

start() {
    podman volume create "$VOL" >/dev/null 2>&1 || true
    podman pod create --name "$POD" --publish "${HOST_PORT}:80" 2>/dev/null \
        || echo "[!] Pod '$POD' co the da ton tai, tiep tuc..."

    echo ">>> Start Django"
    podman run --rm --pod "$POD" --name "${POD}-django-migrate" \
        --env-file django.env -v "${VOL}":/app/data \
        "$DJANGO_IMG" sh -c "cd /app && python manage.py migrate --noinput"

    podman run --rm --pod "$POD" --name "${POD}-django-seed" \
        --env-file django.env -v "${VOL}":/app/data \
        "$DJANGO_IMG" sh -c "cd /app && python manage.py seed_tools --no-signal 2>/dev/null || true"

    podman run -d --pod "$POD" --name "${POD}-django" \
        --env-file django.env -v "${VOL}":/app/data \
        "$DJANGO_IMG" \
        sh -c "cd /app && gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --timeout 120"

    echo ">>> Start Nginx"
    podman run -d --pod "$POD" --name "${POD}-nginx" "$NGINX_IMG"
    echo ">>> Pod ready: http://localhost:${HOST_PORT}"
}

stop() {
    podman pod stop "$POD" 2>/dev/null || true
    podman pod rm "$POD" 2>/dev/null || true
    echo ">>> Stopped"
}

case "${1:-}" in
    build) build ;;
    start) start ;;
    stop) stop ;;
    logs) podman logs --tail 100 -f "${POD}-django" ;;
    ps) podman pod ps --filter name="$POD" ;;
    *) usage ;;
esac