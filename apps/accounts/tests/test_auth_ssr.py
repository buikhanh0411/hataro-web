"""Tests for SSR authentication pages (/login/, /register/) and shared auth shell."""
from django.test import TestCase
from django.urls import reverse


class AuthPageShellTests(TestCase):
    """Login and register share the styled shell (background, avatar, icons)."""

    def test_login_page_uses_the_shared_auth_shell(self):
        resp = self.client.get(reverse("login"))
        self.assertEqual(resp.status_code, 200)
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/css/auth.css"', html)
        self.assertIn('src="/static/img/avatar.png"', html)
        self.assertIn('href="/static/img/favicon.ico"', html)

    def test_register_page_uses_the_shared_auth_shell(self):
        resp = self.client.get(reverse("register"))
        self.assertEqual(resp.status_code, 200)
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/css/auth.css"', html)
        self.assertIn('src="/static/img/avatar.png"', html)

    def test_login_page_keeps_the_next_redirect_target(self):
        resp = self.client.get(reverse("login") + "?next=/snapsound/")
        html = resp.content.decode("utf-8")
        self.assertIn('name="next" value="/snapsound/"', html)

    def test_auth_css_ships_the_dot_grid_background(self):
        from django.contrib.staticfiles import finders

        css_path = finders.find("css/auth.css")
        self.assertIsNotNone(css_path, "css/auth.css must be collectable")
        with open(css_path, encoding="utf-8") as fh:
            css = fh.read()
        self.assertIn("radial-gradient(circle", css)
        self.assertIn("--accent", css)

    def test_login_and_register_pages_show_continue_with_google_button(self):
        for route in ("login", "register"):
            resp = self.client.get(reverse(route) + "?next=/en/y2mate/")
            html = resp.content.decode("utf-8")
            self.assertIn("Continue with Google", html)
            self.assertIn("/login/google/?next=", html)

    def test_google_oauth_ssr_flow_creates_user_and_logs_in(self):
        from unittest.mock import MagicMock, patch
        from django.test import override_settings

        providers = {
            "google": {
                "APP": {
                    "client_id": "test-google-client-id",
                    "secret": "test-google-secret",
                },
                "SCOPE": ["openid", "email", "profile"],
            }
        }
        with override_settings(SOCIALACCOUNT_PROVIDERS=providers):
            start_resp = self.client.get(reverse("google-login") + "?next=/en/y2mate/")
            self.assertEqual(start_resp.status_code, 302)
            self.assertIn("accounts.google.com/o/oauth2/v2/auth", start_resp["Location"])
            state = self.client.session["google_oauth_state"]

            token_mock = MagicMock(ok=True)
            token_mock.json.return_value = {"access_token": "ya29.fake"}
            userinfo_mock = MagicMock(ok=True)
            userinfo_mock.json.return_value = {
                "sub": "google-uid-999",
                "email": "khanh@example.com",
                "given_name": "Khanh",
                "family_name": "Bui",
                "picture": "https://example.com/avatar.png",
            }
            with patch("apps.accounts.web_views.requests.post", return_value=token_mock), patch(
                "apps.accounts.web_views.requests.get", return_value=userinfo_mock
            ):
                cb_resp = self.client.get(
                    reverse("google-callback"),
                    {"code": "auth-code-123", "state": state},
                )
            self.assertEqual(cb_resp.status_code, 302)
            self.assertEqual(cb_resp["Location"], "/en/y2mate/")
            self.assertTrue(int(self.client.session["_auth_user_id"]) > 0)
