from django.db import models
from django.contrib.auth.models import User

# Sử dụng chuẩn User của Django, có thể mở rộng Profile nếu cần
class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    avatar_url = models.URLField(blank=True, default='')
    bio = models.TextField(blank=True, default='')

    def __str__(self):
        return f"Profile của {self.user.username}"
