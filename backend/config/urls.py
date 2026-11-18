from django.contrib import admin
from django.urls import path, include
from django.views.generic import RedirectView

from . import handlers

handler400 = handlers.bad_request
handler403 = handlers.permission_denied
handler404 = handlers.not_found
handler500 = handlers.server_error

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.accounts.urls', namespace='accounts')),
    path('api/', include('apps.tools.urls', namespace='tools')),
    path(
        'api/products/<path:rest>',
        RedirectView.as_view(url='/api/tools/%(rest)s', permanent=True),
    ),
    path(
        'api/products/',
        RedirectView.as_view(url='/api/tools/', permanent=True),
    ),
]
