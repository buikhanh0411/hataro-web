from collections.abc import Iterable

from django.http import HttpRequest, HttpResponse
from django.template.loader import render_to_string


def site_origin(request: HttpRequest) -> str:
    host = request.get_host().split(":")[0]
    is_local = host.startswith("localhost") or host.startswith("127.")
    scheme = "http" if is_local else "https"
    return f"{scheme}://{host}"


class SiteUrls:
    def __init__(self, request: HttpRequest, site_key: str):
        self.origin = site_origin(request)
        self.site_key = site_key
        self.on_subdomain = bool(getattr(request, "downloader_site_key", None))

    def site_path(self, lang: str) -> str:
        prefix = f"/{lang}/" if lang in ("en", "vi") else "/"
        return prefix if self.on_subdomain else f"{prefix}{self.site_key}/"

    def canonical(self, lang: str) -> str:
        return self.origin + self.site_path(lang)

    def hreflangs(self) -> list[dict[str, str]]:
        english = self.canonical("en")
        return [
            {"lang": "en", "url": english},
            {"lang": "vi", "url": self.canonical("vi")},
            {"lang": "x-default", "url": english},
        ]


def sitemap_response(request: HttpRequest, site_keys: Iterable[str]) -> HttpResponse:
    entries = []
    for key in site_keys:
        urls = SiteUrls(request, key)
        alternates = urls.hreflangs()
        for lang, priority in (("en", "1.0"), ("vi", "0.8")):
            entries.append({"url": urls.canonical(lang), "alternates": alternates, "priority": priority})
    xml = render_to_string("downloader/sitemap.xml", {"entries": entries})
    return HttpResponse(xml, content_type="application/xml")
