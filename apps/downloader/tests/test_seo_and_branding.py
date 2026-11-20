"""Tests for SEO catalog, JSON-LD schemas, playlist SEO copy, and site branding."""
from html import escape as html_escape

from django.test import TestCase

from apps.downloader.seo_catalog import SITE_KEYS, build_site_json_ld, get_site_seo


class SeoCatalogTests(TestCase):
    def test_all_three_sites_have_en_and_vi_seo_configs(self):
        self.assertEqual(set(SITE_KEYS), {"y2mate", "snaptik", "snapsound"})
        for key in SITE_KEYS:
            en_cfg = get_site_seo(key, "en")
            vi_cfg = get_site_seo(key, "vi")

            self.assertIn(key, en_cfg["title"].lower())
            self.assertTrue(len(en_cfg["meta_description"]) > 50)
            self.assertTrue(len(en_cfg["keywords"]) >= 5)
            self.assertTrue(len(en_cfg["features"]) >= 3)
            self.assertTrue(len(en_cfg["steps"]) >= 3)
            self.assertTrue(len(en_cfg["faqs"]) >= 3)

            self.assertIn(key, vi_cfg["title"].lower())
            self.assertNotEqual(en_cfg["h1"], vi_cfg["h1"])

    def test_json_ld_contains_web_application_howto_and_faqpage(self):
        schemas = build_site_json_ld("y2mate", "en", "https://y2mate.kaizan.io.vn/")
        types = {item["@type"] for item in schemas}
        self.assertEqual(types, {"WebApplication", "HowTo", "FAQPage"})

    def test_y2mate_faq_copy_describes_the_shipped_tier_model(self):
        """The FAQ renders on the same page as the 429 notice: it must describe
        the real tiers (guest 720p, free 1080p/5 a day, VIP 4K) rather than
        claim free accounts have no daily limit."""
        for lang in ("en", "vi"):
            answers = " ".join(faq["a"] for faq in get_site_seo("y2mate", lang)["faqs"])
            self.assertNotIn("không giới hạn số lượt tải mỗi ngày", answers, lang)
            self.assertNotIn("no daily download limits", answers, lang)
            for fact in ("720p", "1080p", "4K"):
                self.assertIn(fact, answers, f"{lang} faq omits {fact}")


class PlaylistSeoTests(TestCase):
    def test_playlist_copy_is_published_for_platforms_that_support_it(self):
        for site_key in ("y2mate", "snapsound"):
            for lang in ("en", "vi"):
                cfg = get_site_seo(site_key, lang)
                self.assertIn("playlist", cfg, f"{site_key}/{lang} missing playlist copy")
                self.assertTrue(cfg["playlist"]["title"])
                self.assertTrue(cfg["playlist"]["body"])
                self.assertTrue(cfg["playlist"]["cta"])

    def test_tiktok_publishes_no_playlist_copy(self):
        for lang in ("en", "vi"):
            self.assertNotIn("playlist", get_site_seo("snaptik", lang))

    def test_playlist_feature_is_mentioned_in_the_page(self):
        resp = self.client.get("/y2mate/")
        html = resp.content.decode("utf-8")
        cfg = get_site_seo("y2mate", "en")
        self.assertIn(html_escape(cfg["playlist"]["title"]), html)


class SiteBrandingTests(TestCase):
    """Each downloader site must declare its own favicon and avatar."""

    def test_every_site_page_links_the_generated_icons(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/{site_key}/")
            html = resp.content.decode("utf-8")
            self.assertIn('href="/static/img/favicon.ico"', html, site_key)
            self.assertIn('href="/static/img/favicon-32.png"', html, site_key)
            self.assertIn('href="/static/img/apple-touch-icon.png"', html, site_key)

    def test_every_site_page_renders_the_avatar_in_the_header(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/{site_key}/")
            html = resp.content.decode("utf-8")
            self.assertIn('class="brand-avatar"', html)
            self.assertIn('src="/static/img/avatar.png"', html)

    def test_subdomain_pages_keep_the_icons(self):
        resp = self.client.get("/", HTTP_HOST="snaptik.kaizan.io.vn")
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/img/favicon.ico"', html)

    def test_portfolio_no_longer_uses_the_raw_jpeg_as_favicon(self):
        resp = self.client.get("/")
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/img/favicon.ico"', html)
        self.assertNotIn('img/logo.jpg" type="image/jpeg"', html)
