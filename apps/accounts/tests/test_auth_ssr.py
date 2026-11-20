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
