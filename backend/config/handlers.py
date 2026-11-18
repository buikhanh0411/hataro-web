from django.http import JsonResponse


def _wants_json(request):
    return request.path.startswith("/api/") or request.headers.get("Accept", "").startswith(
        "application/json"
    )


def not_found(request, exception=None):
    if _wants_json(request):
        return JsonResponse(
            {"detail": f"Không tìm thấy endpoint: {request.method} {request.path}"},
            status=404,
        )
    return JsonResponse({"detail": "Not found"}, status=404)


def server_error(request):
    if _wants_json(request):
        return JsonResponse({"detail": "Lỗi máy chủ."}, status=500)
    return JsonResponse({"detail": "Server error"}, status=500)


def bad_request(request, exception=None):
    if _wants_json(request):
        return JsonResponse({"detail": "Yêu cầu không hợp lệ."}, status=400)
    return JsonResponse({"detail": "Bad request"}, status=400)


def permission_denied(request, exception=None):
    if _wants_json(request):
        return JsonResponse({"detail": "Không có quyền truy cập."}, status=403)
    return JsonResponse({"detail": "Forbidden"}, status=403)
