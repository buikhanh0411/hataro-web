from django.http import JsonResponse
from .models import Product, Log

def api_products(request):
    """
    API endpoint: GET /api/products/
    Trả về danh sách sản phẩm dưới dạng JSON để React frontend hiển thị lên trang chủ.
    """
    products = Product.objects.all()
    data = [
        {
            "id": str(p.id),
            "name": p.name,
            "tag": p.tag,
            "status": p.status,
            "statusType": p.status_type,
            "description": p.description,
            "tech": p.tech,
            "linkText": p.link_text,
            "url": p.url,
        }
        for p in products
    ]
    return JsonResponse(data, safe=False)


def api_logs(request):
    """
    API endpoint: GET /api/logs/
    Trả về danh sách bài viết ngắn dưới dạng JSON.
    """
    logs = Log.objects.all()
    data = [
        {
            "id": str(l.id),
            "tag": l.tag,
            "title": l.title,
            "date": l.created_at.strftime("%d.%m.%Y"),
        }
        for l in logs
    ]
    return JsonResponse(data, safe=False)
