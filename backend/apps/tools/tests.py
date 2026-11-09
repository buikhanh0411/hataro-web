from datetime import date

from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from apps.tools.models import (
    Tool,
    ToolComment,
    ToolImage,
    ToolSpec,
    ToolChangelog
)


class ToolAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="reviewer",
            email="reviewer@example.com",
            password="password123"
        )
        self.p1 = Tool.objects.create(
            title="SePay Gateway Hub",
            slug="sepay-gateway-hub",
            tag="TOOL",
            status="LIVE",
            status_type="success",
            is_paid=True,
            price=299000,
            short_description="Cổng thanh toán tự động VietQR / SePay",
            detailed_content="Nội dung chi tiết về SePay Gateway",
        )
        self.p2 = Tool.objects.create(
            title="Conway Game of Life",
            slug="conway-game-of-life",
            tag="CORE",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Thuật toán tế bào mô phỏng trên canvas",
            detailed_content="Chi tiết Game of Life"
        )

        self.list_url = reverse("tools:tool-list")
        self.detail_url = reverse("tools:tool-detail", kwargs={"slug": self.p1.slug})
        self.comment_url = reverse("tools:tool-add-comment", kwargs={"slug": self.p1.slug})

    def test_list_tools_success(self):
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Results should be in paginated 'results' format
        results = response.data.get("results", response.data)
        self.assertEqual(len(results), 2)

    def test_list_tools_paginated_8_per_page(self):
        for i in range(10):
            Tool.objects.create(title=f"Tool {i}")
        response = self.client.get(self.list_url)
        self.assertEqual(len(response.data["results"]), 8)
        self.assertEqual(response.data["count"], 12)
        self.assertIsNotNone(response.data["next"])

        page2 = self.client.get(f"{self.list_url}?page=2")
        self.assertEqual(len(page2.data["results"]), 4)

    def test_tags_endpoint(self):
        response = self.client.get(reverse("tools:tool-tags"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, ["ALL", "CORE", "TOOL"])

    def test_filter_tools_by_search_and_tag(self):
        response = self.client.get(f"{self.list_url}?search=sepay")
        results = response.data.get("results", response.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["title"], "SePay Gateway Hub")

        response_tag = self.client.get(f"{self.list_url}?tag=CORE")
        results_tag = response_tag.data.get("results", response_tag.data)
        self.assertEqual(len(results_tag), 1)
        self.assertEqual(results_tag[0]["title"], "Conway Game of Life")

    def test_filter_tools_by_is_paid(self):
        response = self.client.get(f"{self.list_url}?is_paid=true")
        results = response.data.get("results", response.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["title"], "SePay Gateway Hub")

        response_free = self.client.get(f"{self.list_url}?is_paid=false")
        results_free = response_free.data.get("results", response_free.data)
        self.assertEqual(len(results_free), 1)
        self.assertEqual(results_free[0]["title"], "Conway Game of Life")

    def test_retrieve_product_detail_success(self):
        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["slug"], "sepay-gateway-hub")
        self.assertTrue(response.data["is_paid"])
        self.assertEqual(response.data["price"], 299000)
        self.assertIn("specs", response.data)
        self.assertIn("changelogs", response.data)
        self.assertIn("images", response.data)
        self.assertIn("comments", response.data)

    def test_retrieve_product_detail_nested_data(self):
        ToolImage.objects.create(
            tool=self.p1,
            image_url="https://example.com/sepay.png",
            caption="Dashboard",
            order=1
        )
        ToolSpec.objects.create(
            tool=self.p1,
            spec_key="Runtime",
            spec_value="Python 3.14",
            order=1
        )
        ToolChangelog.objects.create(
            tool=self.p1,
            version="v1.0.0",
            notes="Khởi tạo.",
            release_date=date(2026, 1, 1)
        )

        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["images"]), 1)
        self.assertEqual(response.data["images"][0]["image_url"], "https://example.com/sepay.png")
        self.assertEqual(len(response.data["specs"]), 1)
        self.assertEqual(response.data["specs"][0]["spec_key"], "Runtime")
        self.assertEqual(len(response.data["changelogs"]), 1)
        self.assertEqual(response.data["changelogs"][0]["version"], "v1.0.0")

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
            format="json"
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ToolComment.objects.filter(tool=self.p1).count(), 1)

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

    def test_retrieve_product_not_found_returns_404(self):
        url = reverse("tools:tool-detail", kwargs={"slug": "khong-ton-tai"})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_auto_slug_unique_on_duplicate_title(self):
        p3 = Tool.objects.create(title="SePay Gateway Hub")
        p4 = Tool.objects.create(title="SePay Gateway Hub")
        self.assertEqual(p3.slug, "sepay-gateway-hub-1")
        self.assertEqual(p4.slug, "sepay-gateway-hub-2")

