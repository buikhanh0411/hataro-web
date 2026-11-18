from apps.downloader.seo_catalog import SITE_KEYS


DOWNLOADER_SUBDOMAINS = {key: key for key in SITE_KEYS}


class MultiSiteHostMiddleware:
    """
    Detects downloader site from Host header subdomain.
    Sets request.downloader_site_key when a known subdomain is found.
    Rewrites the URL path so that:
      /           -> /<site_key>/
      /vi/        -> /vi/<site_key>/
      /download/  -> /<site_key>/download/
      /sitemap.xml -> /<site_key>/sitemap.xml
    E.g. Host: snaptik.kaizan.io.vn GET / → rewritten to /snaptik/
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        host = request.get_host().split(":")[0].lower()
        request.downloader_site_key = None

        for sub_key in DOWNLOADER_SUBDOMAINS:
            if host.startswith(sub_key + "."):
                request.downloader_site_key = sub_key
                request.downloader_base_domain = host[len(sub_key) + 1:]

                # Rewrite path for subdomain routing
                path = request.path_info
                if path == "/":
                    request.path_info = f"/{sub_key}/"
                elif path == "/vi/":
                    request.path_info = f"/vi/{sub_key}/"
                elif path == "/download/":
                    request.path_info = f"/{sub_key}/download/"
                elif path == "/sitemap.xml":
                    request.path_info = f"/{sub_key}/sitemap.xml"
                break

        return self.get_response(request)
