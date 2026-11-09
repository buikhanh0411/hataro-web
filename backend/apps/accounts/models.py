from django.db import models
from django.contrib.auth.models import User


class Gender(models.TextChoices):
    FEMALE = "female", "Nữ"
    MALE = "male", "Nam"
    NONBINARY = "nonbinary", "Phi nhị giới"
    UNDISCLOSED = "undisclosed", "Không muốn trả lời"


# Sử dụng chuẩn User của Django, có thể mở rộng Profile nếu cần
class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    avatar_url = models.URLField(blank=True, default='')
    bio = models.TextField(blank=True, default='')
    display_name = models.CharField(max_length=50, blank=True, default='')
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(
        max_length=20, choices=Gender.choices, blank=True, default=''
    )

    def __str__(self):
        return f"Profile của {self.user.username}"
