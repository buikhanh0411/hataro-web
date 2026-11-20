"""Tests for JWT registration, profile patching, and token authentication API."""
from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class AccountsAuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="testuser",
            email="test@example.com",
            password="password123",
        )
        self.register_url = reverse("accounts:register")
        self.login_url = reverse("accounts:token_obtain_pair")
        self.me_url = reverse("accounts:current_user")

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
        response = self.client.post(self.register_url, payload, format="json")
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
        response = self.client.post(self.register_url, payload, format="json")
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
        response = self.client.post(self.register_url, payload, format="json")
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
        response = self.client.post(self.register_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_me_updates_profile(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(
            self.me_url,
            {"display_name": "Tên Mới", "avatar_url": "https://example.com/a.png", "bio": "Hi"},
            format="json",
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
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("display_name", response.data)
        self.assertIn("avatar_url", response.data)

    def test_patch_me_requires_auth(self):
        response = self.client.patch(self.me_url, {"display_name": "Anon"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_jwt_token_success(self):
        payload = {"username": "testuser", "password": "password123"}
        response = self.client.post(self.login_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

        access_token = response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")
        me_resp = self.client.get(self.me_url)
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.data["username"], "testuser")
        self.assertIn("avatar_url", me_resp.data)
        self.assertIn("bio", me_resp.data)
