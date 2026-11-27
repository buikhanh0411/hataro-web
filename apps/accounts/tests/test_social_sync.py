"""Tests for OAuth social profile sync (Google / GitHub via django-allauth)."""
from allauth.socialaccount.models import SocialAccount
from django.contrib.auth.models import User
from django.test import TestCase

from apps.accounts.social_profiles import sync_social_profile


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
        self._make_account(
            user,
            {
                "sub": "123",
                "email": "g@example.com",
                "given_name": "Nam",
                "family_name": "Nguyen",
                "picture": "https://example.com/pic.jpg",
            },
        )
        sync_social_profile(user)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Nam")
        self.assertEqual(user.last_name, "Nguyen")
        self.assertEqual(user.email, "g@example.com")
        profile = user.profile
        self.assertEqual(profile.avatar_url, "https://example.com/pic.jpg")

    def test_sync_github_profile(self):
        user = User.objects.create_user(username="ghuser", password="x")
        self._make_account(
            user,
            {
                "login": "ghuser",
                "name": "Tran Van B",
                "avatar_url": "https://avatars.example.com/gh.png",
                "bio": "Dev",
            },
        )
        sync_social_profile(user)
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
        sync_social_profile(user)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Old")
        self.assertEqual(user.last_name, "Name")
