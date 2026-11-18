from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from allauth.socialaccount.models import SocialAccount

from .views import _sync_social_profile


class AccountsAuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="testuser",
            email="test@example.com",
            password="password123"
        )
        self.register_url = reverse('accounts:register')
        self.login_url = reverse('accounts:token_obtain_pair')
        self.me_url = reverse('accounts:current_user')

    def test_register_user_success(self):
        payload = {
            "username": "newuser",
            "email": "new@example.com",
            "password": "securepass123",
            "password_confirm": "securepass123",
            "display_name": "Bạn Mới",
            "date_of_birth": "2000-01-15",
            "gender": "nonbinary",
        }
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("tokens", response.data)
        self.assertIn("access", response.data["tokens"])
        self.assertEqual(response.data["user"]["display_name"], "Bạn Mới")
        self.assertEqual(response.data["user"]["date_of_birth"], "2000-01-15")
        self.assertEqual(response.data["user"]["gender"], "nonbinary")
        self.assertTrue(User.objects.filter(username="newuser").exists())

    def test_register_requires_profile_fields(self):
        payload = {
            "username": "shortname",
            "password": "securepass123",
            "password_confirm": "securepass123",
            "display_name": "ab",
        }
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("display_name", response.data)
        self.assertIn("date_of_birth", response.data)
        self.assertIn("gender", response.data)

    def test_register_rejects_future_date_of_birth(self):
        payload = {
            "username": "futureuser",
            "password": "securepass123",
            "password_confirm": "securepass123",
            "display_name": "Future",
            "date_of_birth": "2999-01-01",
            "gender": "male",
        }
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date_of_birth", response.data)

    def test_register_password_mismatch(self):
        payload = {
            "username": "mismatchuser",
            "password": "password123",
            "password_confirm": "differentpass",
            "display_name": "Mismatch",
            "date_of_birth": "1999-05-05",
            "gender": "female",
        }
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_me_updates_profile(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(
            self.me_url,
            {"display_name": "Tên Mới", "avatar_url": "https://example.com/a.png", "bio": "Hi"},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["display_name"], "Tên Mới")
        self.assertEqual(response.data["avatar_url"], "https://example.com/a.png")
        self.assertEqual(response.data["bio"], "Hi")

    def test_patch_me_rejects_bad_values(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(
            self.me_url,
            {"display_name": "ab", "avatar_url": "javascript:alert(1)"},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("display_name", response.data)
        self.assertIn("avatar_url", response.data)

    def test_patch_me_requires_auth(self):
        response = self.client.patch(self.me_url, {"display_name": "Anon"}, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_jwt_token_success(self):
        payload = {
            "username": "testuser",
            "password": "password123"
        }
        response = self.client.post(self.login_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

        # Test authenticated me endpoint with Bearer token
        access_token = response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")
        me_resp = self.client.get(self.me_url)
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.data["username"], "testuser")
        self.assertIn("avatar_url", me_resp.data)
        self.assertIn("bio", me_resp.data)


class SocialProfileSyncTests(TestCase):
    def _make_account(self, user, extra_data):
        return SocialAccount.objects.create(
            user=user,
            provider="google",
            uid=str(user.id),
            extra_data=extra_data,
        )

    def test_sync_google_profile(self):
        user = User.objects.create_user(username="guser", password="x")
        self._make_account(user, {
            "sub": "123",
            "email": "g@example.com",
            "given_name": "Nam",
            "family_name": "Nguyen",
            "picture": "https://example.com/pic.jpg",
        })
        _sync_social_profile(user)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Nam")
        self.assertEqual(user.last_name, "Nguyen")
        self.assertEqual(user.email, "g@example.com")
        profile = user.profile
        self.assertEqual(profile.avatar_url, "https://example.com/pic.jpg")

    def test_sync_github_profile(self):
        user = User.objects.create_user(username="ghuser", password="x")
        self._make_account(user, {
            "login": "ghuser",
            "name": "Tran Van B",
            "avatar_url": "https://avatars.example.com/gh.png",
            "bio": "Dev",
        })
        _sync_social_profile(user)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Tran")
        self.assertEqual(user.last_name, "Van B")
        profile = user.profile
        self.assertEqual(profile.avatar_url, "https://avatars.example.com/gh.png")
        self.assertEqual(profile.bio, "Dev")

    def test_sync_keeps_existing_values(self):
        user = User.objects.create_user(
            username="keep", first_name="Old", last_name="Name", password="x"
        )
        self._make_account(user, {"name": "New Name", "picture": "https://x.com/a.png"})
        _sync_social_profile(user)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Old")
        self.assertEqual(user.last_name, "Name")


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
