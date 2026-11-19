from django.db import models
from django.db.models import F
from django.contrib.auth.models import User
from django.utils import timezone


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


class VipPlan(models.TextChoices):
    ONE_TIME = "one_time", "One-time (6,000đ)"
    MONTHLY = "monthly", "Monthly ($3/month)"


class VipSubscription(models.Model):
    """VIP subscription — unlocks unlimited playlist downloads across all tools."""
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="vip")
    plan = models.CharField(max_length=20, choices=VipPlan.choices, default=VipPlan.ONE_TIME)
    is_active = models.BooleanField(default=True)
    activated_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(null=True, blank=True, help_text="Null = one-time (never expires once activated)")
    downloads_used = models.PositiveIntegerField(default=0, help_text="For one-time plan: 1 use only")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "VIP Subscription"
        verbose_name_plural = "VIP Subscriptions"

    def __str__(self):
        status = "Active" if self.is_vip_active else "Expired"
        return f"{self.user.username} — {self.get_plan_display()} ({status})"

    @property
    def is_vip_active(self) -> bool:
        if not self.is_active:
            return False
        if self.plan == VipPlan.ONE_TIME:
            return self.downloads_used < 1
        if self.plan == VipPlan.MONTHLY:
            if self.expires_at and timezone.now() > self.expires_at:
                return False
            return True
        return False

    def consume_one_time(self):
        """Atomically mark a one-time VIP download as used."""
        if self.plan == VipPlan.ONE_TIME and self.pk is not None:
            VipSubscription.objects.filter(pk=self.pk, plan=VipPlan.ONE_TIME).update(
                downloads_used=F("downloads_used") + 1,
                updated_at=timezone.now(),
            )
            self.refresh_from_db(fields=["downloads_used", "updated_at"])
