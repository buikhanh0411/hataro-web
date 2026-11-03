from django.urls import path
from . import views

app_name = 'core'

urlpatterns = [
    path('api/products/', views.api_products, name='api_products'),
    path('api/logs/', views.api_logs, name='api_logs'),
]
