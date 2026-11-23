"""Unit tests for config.middleware.GlobalRateLimitMiddleware."""
from django.core.cache import cache
from django.test import TestCase, override_settings


class GlobalRateLimitMiddlewareTests(TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 3,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": ("/static/", "/robots.txt"),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_allows_up_to_limit_then_returns_429_with_headers(self):
        for expected_remaining in ("2", "1", "0"):
            res = self.client.get("/about/", REMOTE_ADDR="10.0.0.1")
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res["X-RateLimit-Limit"], "3")
            self.assertEqual(res["X-RateLimit-Remaining"], expected_remaining)
            self.assertIn("X-RateLimit-Reset", res)

        blocked = self.client.get("/about/", REMOTE_ADDR="10.0.0.1")
        self.assertEqual(blocked.status_code, 429)
        self.assertEqual(blocked["X-RateLimit-Limit"], "3")
        self.assertEqual(blocked["X-RateLimit-Remaining"], "0")
        self.assertIn("Retry-After", blocked)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": (),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_limits_are_isolated_per_ip(self):
        self.assertEqual(self.client.get("/about/", REMOTE_ADDR="10.0.0.1").status_code, 200)
        self.assertEqual(self.client.get("/about/", REMOTE_ADDR="10.0.0.1").status_code, 429)

        # Different IP still gets its own quota
        self.assertEqual(self.client.get("/about/", REMOTE_ADDR="10.0.0.2").status_code, 200)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": (),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_uses_cloudflare_and_forwarded_ip_headers_when_trusted(self):
        # Same REMOTE_ADDR (nginx/tunnel), different CF-Connecting-IP
        r1 = self.client.get(
            "/about/", REMOTE_ADDR="127.0.0.1", HTTP_CF_CONNECTING_IP="203.0.113.10"
        )
        r2 = self.client.get(
            "/about/", REMOTE_ADDR="127.0.0.1", HTTP_CF_CONNECTING_IP="203.0.113.10"
        )
        r3 = self.client.get(
            "/about/", REMOTE_ADDR="127.0.0.1", HTTP_CF_CONNECTING_IP="203.0.113.11"
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 429)
        self.assertEqual(r3.status_code, 200)

        # Fallback to first IP in X-Forwarded-For
        x1 = self.client.get(
            "/about/", REMOTE_ADDR="127.0.0.1", HTTP_X_FORWARDED_FOR="198.51.100.5, 10.0.0.1"
        )
        x2 = self.client.get(
            "/about/", REMOTE_ADDR="127.0.0.1", HTTP_X_FORWARDED_FOR="198.51.100.5, 10.0.0.2"
        )
        self.assertEqual(x1.status_code, 200)
        self.assertEqual(x2.status_code, 429)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": False,
            "EXEMPT_PATHS": (),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_ignores_proxy_headers_when_untrusted(self):
        r1 = self.client.get(
            "/about/", REMOTE_ADDR="10.0.0.9", HTTP_CF_CONNECTING_IP="203.0.113.1"
        )
        r2 = self.client.get(
            "/about/", REMOTE_ADDR="10.0.0.9", HTTP_CF_CONNECTING_IP="203.0.113.2"
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 429)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": ("/robots.txt",),
            "EXEMPT_IPS": {"192.168.1.99"},
            "CACHE_ALIAS": "default",
        }
    )
    def test_exempt_paths_and_ips_bypass_rate_limit(self):
        for _ in range(3):
            self.assertEqual(self.client.get("/robots.txt", REMOTE_ADDR="10.0.0.5").status_code, 200)
            self.assertEqual(self.client.get("/about/", REMOTE_ADDR="192.168.1.99").status_code, 200)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": True,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": (),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_api_route_returns_json_429(self):
        self.client.get("/api/tools/", REMOTE_ADDR="10.0.0.7")
        blocked = self.client.get("/api/tools/", REMOTE_ADDR="10.0.0.7")
        self.assertEqual(blocked.status_code, 429)
        self.assertEqual(blocked["Content-Type"], "application/json")
        payload = blocked.json()
        self.assertIn("detail", payload)
        self.assertIn("retry_after", payload)

    @override_settings(
        RATE_LIMIT={
            "ENABLED": False,
            "REQUESTS_PER_MINUTE": 1,
            "WINDOW_SECONDS": 60,
            "TRUST_PROXY_HEADERS": True,
            "EXEMPT_PATHS": (),
            "EXEMPT_IPS": set(),
            "CACHE_ALIAS": "default",
        }
    )
    def test_disabled_flag_bypasses_rate_limit(self):
        for _ in range(3):
            self.assertEqual(self.client.get("/about/", REMOTE_ADDR="10.0.0.8").status_code, 200)
