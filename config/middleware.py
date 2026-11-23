"""Global IP-based rate-limiting middleware configured via settings.RATE_LIMIT."""
import time
from typing import Any

from django.conf import settings
from django.core.cache import caches
from django.http import HttpRequest, HttpResponse, JsonResponse

DEFAULT_RATE_LIMIT: dict[str, Any] = {
    "ENABLED": True,
    "REQUESTS_PER_MINUTE": 60,
    "WINDOW_SECONDS": 60,
    "TRUST_PROXY_HEADERS": True,
    "EXEMPT_PATHS": ("/static/", "/media/", "/robots.txt", "/favicon.ico"),
    "EXEMPT_IPS": set(),
    "CACHE_ALIAS": "default",
}


class GlobalRateLimitMiddleware:
    """Enforce a global per-IP request limit per time window.

    Reads ``settings.RATE_LIMIT`` on each request so changes via
    ``@override_settings`` or dynamic config take effect immediately.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        cfg = self._config()
        if not cfg["ENABLED"]:
            return self.get_response(request)

        limit = int(cfg["REQUESTS_PER_MINUTE"])
        window = max(int(cfg["WINDOW_SECONDS"]), 1)
        if limit <= 0:
            return self.get_response(request)

        if self._is_exempt_path(request.path_info, cfg["EXEMPT_PATHS"]):
            return self.get_response(request)

        client_ip = self._get_client_ip(request, cfg["TRUST_PROXY_HEADERS"])
        if client_ip in cfg["EXEMPT_IPS"]:
            return self.get_response(request)

        now = int(time.time())
        bucket = now // window
        reset_at = (bucket + 1) * window
        retry_after = max(reset_at - now, 1)

        cache = caches[cfg["CACHE_ALIAS"]]
        cache_key = f"rl:ip:{client_ip}:{bucket}"
        count = self._increment_counter(cache, cache_key, timeout=window + 1)
        remaining = max(limit - count, 0)

        if count > limit:
            response = self._rate_limited_response(request, retry_after)
            response["Retry-After"] = str(retry_after)
        else:
            response = self.get_response(request)

        response["X-RateLimit-Limit"] = str(limit)
        response["X-RateLimit-Remaining"] = str(remaining)
        response["X-RateLimit-Reset"] = str(reset_at)
        return response

    @staticmethod
    def _config() -> dict[str, Any]:
        user_cfg = getattr(settings, "RATE_LIMIT", None) or {}
        merged = {**DEFAULT_RATE_LIMIT, **user_cfg}
        return merged

    @staticmethod
    def _is_exempt_path(path: str, exempt_paths) -> bool:
        return any(path == prefix or path.startswith(prefix) for prefix in exempt_paths)

    @staticmethod
    def _get_client_ip(request: HttpRequest, trust_proxy: bool) -> str:
        if trust_proxy:
            cf_ip = request.META.get("HTTP_CF_CONNECTING_IP", "").strip()
            if cf_ip:
                return cf_ip

            xff = request.META.get("HTTP_X_FORWARDED_FOR", "").strip()
            if xff:
                first_ip = xff.split(",")[0].strip()
                if first_ip:
                    return first_ip

            real_ip = request.META.get("HTTP_X_REAL_IP", "").strip()
            if real_ip:
                return real_ip

        return request.META.get("REMOTE_ADDR", "").strip() or "unknown"

    @staticmethod
    def _increment_counter(cache, key: str, timeout: int) -> int:
        if cache.add(key, 1, timeout=timeout):
            return 1
        try:
            return cache.incr(key)
        except ValueError:
            cache.set(key, 1, timeout=timeout)
            return 1

    @staticmethod
    def _rate_limited_response(request: HttpRequest, retry_after: int) -> HttpResponse:
        wants_json = request.path_info.startswith("/api/") or (
            "application/json" in request.headers.get("Accept", "")
        )
        if wants_json:
            return JsonResponse(
                {
                    "detail": "Too many requests. Please slow down and try again.",
                    "retry_after": retry_after,
                },
                status=429,
            )
        return HttpResponse(
            "429 Too Many Requests — Please slow down and try again shortly.",
            status=429,
            content_type="text/plain; charset=utf-8",
        )
