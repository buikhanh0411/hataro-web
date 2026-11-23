"""
SSR views for portfolio pages — no JavaScript, pure Django templates.
"""
from django.core.paginator import Paginator
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.template.loader import render_to_string

from apps.downloader.seo_catalog import SITE_KEYS
from apps.tools.models import Tool, ToolImage, ToolSpec, ToolChangelog, ToolComment


def _get_theme(request: HttpRequest) -> str:
    return request.COOKIES.get("theme", "dark")


def _base_context(request: HttpRequest, active_nav: str = "") -> dict:
    return {
        "theme": _get_theme(request),
        "active_nav": active_nav,
    }


def home_view(request: HttpRequest) -> HttpResponse:
    tools = Tool.objects.all().order_by("order", "-created_at")[:4]
    context = {
        **_base_context(request, "home"),
        "tools": tools,
    }
    html = render_to_string("portfolio/home.html", context, request=request)
    return HttpResponse(html)


def tools_list_view(request: HttpRequest) -> HttpResponse:
    qs = Tool.objects.all().order_by("order", "-created_at")

    query = request.GET.get("q", "").strip()
    active_tag = request.GET.get("tag", "").strip()

    if query:
        qs = qs.filter(title__icontains=query)
    if active_tag:
        qs = qs.filter(tag__iexact=active_tag)

    # Collect unique tags
    tags = (
        Tool.objects.exclude(tag__isnull=True)
        .exclude(tag="")
        .values_list("tag", flat=True)
        .distinct()
        .order_by("tag")
    )

    paginator = Paginator(qs, 12)
    page_number = request.GET.get("page", 1)
    page_obj = paginator.get_page(page_number)

    context = {
        **_base_context(request, "tools"),
        "tools": page_obj.object_list,
        "page_obj": page_obj,
        "tags": list(tags),
        "active_tag": active_tag,
        "query": query,
    }
    html = render_to_string("portfolio/tools_list.html", context, request=request)
    return HttpResponse(html)


def tool_detail_view(request: HttpRequest, slug: str) -> HttpResponse:
    tool = get_object_or_404(Tool, slug=slug)
    active_tab = request.GET.get("tab", "content")

    images = ToolImage.objects.filter(tool=tool).order_by("order")
    specs = ToolSpec.objects.filter(tool=tool).order_by("order")
    changelogs = ToolChangelog.objects.filter(tool=tool).order_by("-release_date")
    comments = ToolComment.objects.filter(tool=tool).order_by("-created_at")

    # Handle comment submission
    if request.method == "POST" and request.user.is_authenticated:
        body = request.POST.get("content", "").strip()
        if body:
            ToolComment.objects.create(
                tool=tool,
                user=request.user,
                content=body,
            )
            return HttpResponseRedirect(f"/tools/{slug}/?tab=comments")

    context = {
        **_base_context(request, "tools"),
        "tool": tool,
        "active_tab": active_tab,
        "images": images,
        "specs": specs,
        "changelogs": changelogs,
        "comments": comments,
        "comments_count": comments.count(),
    }
    html = render_to_string("portfolio/tool_detail.html", context, request=request)
    return HttpResponse(html)


def about_view(request: HttpRequest) -> HttpResponse:
    context = _base_context(request, "about")
    html = render_to_string("portfolio/about.html", context, request=request)
    return HttpResponse(html)


def theme_toggle_view(request: HttpRequest) -> HttpResponse:
    current = _get_theme(request)
    new_theme = "light" if current == "dark" else "dark"
    next_url = request.GET.get("next", "/")
    response = HttpResponseRedirect(next_url)
    response.set_cookie("theme", new_theme, max_age=365 * 24 * 60 * 60, samesite="Lax")
    return response


def _base_origin(request: HttpRequest) -> str:
    host = request.get_host().split(":")[0]
    is_local = host.startswith("localhost") or host.startswith("127.")
    scheme = "http" if is_local else "https"
    return f"{scheme}://{host}"


def robots_txt_view(request: HttpRequest) -> HttpResponse:
    base = _base_origin(request)
    sub_key = getattr(request, "downloader_site_key", None)
    if sub_key in SITE_KEYS:
        sitemaps = [f"Sitemap: {base}/sitemap.xml"]
    else:
        sitemaps = [f"Sitemap: {base}/sitemap.xml"] + [
            f"Sitemap: {base}/{key}/sitemap.xml" for key in SITE_KEYS
        ]

    lines = [
        "User-agent: *",
        "Allow: /",
        "",
        *sitemaps,
    ]
    return HttpResponse("\n".join(lines), content_type="text/plain")


def portfolio_sitemap_view(request: HttpRequest) -> HttpResponse:
    """Root /sitemap.xml — lists only the 3 downloader tools (EN + VI with hreflang)."""
    base = _base_origin(request)

    xml_items = []
    for site_key in SITE_KEYS:
        en_url = f"{base}/en/{site_key}/"
        vi_url = f"{base}/vi/{site_key}/"
        alternates = (
            f'    <xhtml:link rel="alternate" hreflang="en" href="{en_url}" />\n'
            f'    <xhtml:link rel="alternate" hreflang="vi" href="{vi_url}" />\n'
            f'    <xhtml:link rel="alternate" hreflang="x-default" href="{en_url}" />'
        )
        xml_items.append(
            f"  <url>\n"
            f"    <loc>{en_url}</loc>\n"
            f"{alternates}\n"
            f"    <changefreq>weekly</changefreq>\n"
            f"    <priority>1.0</priority>\n"
            f"  </url>"
        )
        xml_items.append(
            f"  <url>\n"
            f"    <loc>{vi_url}</loc>\n"
            f"{alternates}\n"
            f"    <changefreq>weekly</changefreq>\n"
            f"    <priority>0.8</priority>\n"
            f"  </url>"
        )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + "\n".join(xml_items)
        + "\n</urlset>"
    )
    return HttpResponse(xml, content_type="application/xml")
