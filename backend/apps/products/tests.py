from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from apps.products.models import Product, ProductComment


class ProductAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="reviewer",
            email="reviewer@example.com",
            password="password123"
        )
        self.p1 = Product.objects.create(
            title="SePay Gateway Hub",
            slug="sepay-gateway-hub",
            tag="TOOL",
            status="LIVE",
            status_type="success",
            is_paid=True,
            price=299000,
            short_description="Cổng thanh toán tự động VietQR / SePay",
            detailed_content="Nội dung chi tiết về SePay Gateway",
            demo_url="https://sepay.vn"
        )
        self.p2 = Product.objects.create(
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

        self.list_url = reverse("products:product-list")
        self.detail_url = reverse("products:product-detail", kwargs={"slug": self.p1.slug})
        self.comment_url = reverse("products:product-add-comment", kwargs={"slug": self.p1.slug})

    def test_list_products_success(self):
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Results should be in paginated 'results' format
        results = response.data.get("results", response.data)
        self.assertEqual(len(results), 2)

    def test_filter_products_by_search_and_tag(self):
        response = self.client.get(f"{self.list_url}?search=sepay")
        results = response.data.get("results", response.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["title"], "SePay Gateway Hub")

        response_tag = self.client.get(f"{self.list_url}?tag=CORE")
        results_tag = response_tag.data.get("results", response_tag.data)
        self.assertEqual(len(results_tag), 1)
        self.assertEqual(results_tag[0]["title"], "Conway Game of Life")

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
        self.assertEqual(ProductComment.objects.filter(product=self.p1).count(), 1)

    def test_retrieve_product_not_found_returns_404(self):
        url = reverse("products:product-detail", kwargs={"slug": "khong-ton-tai"})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

