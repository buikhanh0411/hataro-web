from django.test import TestCase, Client
from django.urls import reverse
from core.models import Product, Log

class ApiEndpointsTest(TestCase):
    def setUp(self):
        self.client = Client()
        Product.objects.create(
            name="Test Product",
            tag="TEST",
            status="LIVE",
            status_type="success",
            description="Test description",
            tech="React",
            link_text="view",
            url="https://example.com"
        )
        Log.objects.create(
            tag="#99",
            title="Test Log",
            content="Test content"
        )

    def test_api_products(self):
        response = self.client.get('/api/products/')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIsInstance(data, list)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['name'], "Test Product")

    def test_api_logs(self):
        response = self.client.get('/api/logs/')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIsInstance(data, list)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['tag'], "#99")
