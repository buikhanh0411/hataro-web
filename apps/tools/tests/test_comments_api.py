"""Tests for Tool comments API (auth, creation, 10s cooldown, ownership deletion)."""
from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.tools.models import Tool, ToolComment


class ToolCommentAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="reviewer",
            email="reviewer@example.com",
            password="password123",
        )
        self.p1 = Tool.objects.create(
            title="SePay Gateway Hub",
            slug="sepay-gateway-hub",
            tag="TOOL",
            status="LIVE",
            status_type="success",
            is_paid=True,
            price=299000,
        )
        self.p2 = Tool.objects.create(
            title="Conway Game of Life",
            slug="conway-game-of-life",
            tag="CORE",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
        )
        self.comment_url = reverse("tools:tool-add-comment", kwargs={"slug": self.p1.slug})

    def test_comment_unauthorized_fails(self):
        payload = {"content": "Tin nhắn từ khách chưa đăng nhập"}
        response = self.client.post(self.comment_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_comment_authenticated_success(self):
        self.client.force_authenticate(user=self.user)
        payload = {"content": "Sản phẩm SePay này quá tuyệt vời!"}
        response = self.client.post(self.comment_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["content"], payload["content"])
        self.assertEqual(response.data["author"], "reviewer")
        self.assertEqual(ToolComment.objects.filter(tool=self.p1).count(), 1)

    def test_comment_cooldown_blocks_spam(self):
        self.client.force_authenticate(user=self.user)
        payload = {"content": "Bình luận đầu tiên."}
        first = self.client.post(self.comment_url, payload, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        second = self.client.post(
            self.comment_url,
            {"content": "Bình luận thứ hai quá nhanh."},
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ToolComment.objects.filter(tool=self.p1).count(), 1)

    def test_web_form_shares_cooldown_with_api(self):
        self.client.force_login(self.user)
        detail = f"/tools/{self.p1.slug}/"
        first = self.client.post(detail, {"content": "First comment"})
        self.assertRedirects(first, detail + "?tab=comments")
        self.client.force_authenticate(user=self.user)
        api = self.client.post(self.comment_url, {"content": "Too soon"}, format="json")
        self.assertEqual(api.status_code, 400)
        web = self.client.post(detail, {"content": "Try again"})
        self.assertContains(web, "10 giây")
        self.assertContains(web, "Try again")
        self.assertEqual(ToolComment.objects.filter(user=self.user).count(), 1)

    def test_delete_comment_by_owner(self):
        self.client.force_authenticate(user=self.user)
        created = self.client.post(self.comment_url, {"content": "Sẽ xoá."}, format="json")
        comment_id = created.data["id"]

        url = f"/api/tools/{self.p1.slug}/comments/{comment_id}/"
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(ToolComment.objects.filter(tool=self.p1).count(), 0)

    def test_delete_comment_by_other_user_forbidden(self):
        self.client.force_authenticate(user=self.user)
        created = self.client.post(self.comment_url, {"content": "Của tôi."}, format="json")
        comment_id = created.data["id"]

        other = User.objects.create_user(username="other", password="x")
        self.client.force_authenticate(user=other)
        url = f"/api/tools/{self.p1.slug}/comments/{comment_id}/"
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(ToolComment.objects.filter(pk=comment_id).count(), 1)

    def test_delete_comment_anonymous_unauthorized(self):
        self.client.force_authenticate(user=self.user)
        created = self.client.post(self.comment_url, {"content": "Của tôi."}, format="json")
        comment_id = created.data["id"]

        self.client.force_authenticate(user=None)
        url = f"/api/tools/{self.p1.slug}/comments/{comment_id}/"
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_delete_comment_wrong_product_returns_404(self):
        self.client.force_authenticate(user=self.user)
        created = self.client.post(self.comment_url, {"content": "Của tôi."}, format="json")
        comment_id = created.data["id"]

        url = f"/api/tools/{self.p2.slug}/comments/{comment_id}/"
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
