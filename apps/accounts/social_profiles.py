from allauth.socialaccount.models import SocialAccount

from .models import UserProfile


def _split_name(data):
    full = (data.get("name") or "").strip()
    given = data.get("given_name") or ""
    family = data.get("family_name") or ""
    if not given and full:
        parts = full.split(" ", 1)
        given = parts[0]
        family = family or (parts[1] if len(parts) > 1 else "")
    return given[:150], family[:150]


def sync_social_profile(user):
    """Đồng bộ tên/email/avatar/bio từ dữ liệu nhà cung cấp OAuth."""
    account = SocialAccount.objects.filter(user=user).order_by("-id").first()
    if not account:
        return

    data = account.extra_data or {}
    given, family = _split_name(data)

    user_changes = []
    if given and not user.first_name:
        user.first_name = given
        user_changes.append("first_name")
    if family and not user.last_name:
        user.last_name = family
        user_changes.append("last_name")
    if data.get("email") and not user.email:
        user.email = data["email"]
        user_changes.append("email")
    if user_changes:
        user.save(update_fields=user_changes)

    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile_changes = []
    avatar = data.get("picture") or data.get("avatar_url") or ""
    if avatar and not profile.avatar_url:
        profile.avatar_url = avatar
        profile_changes.append("avatar_url")
    if data.get("bio") and not profile.bio:
        profile.bio = data["bio"]
        profile_changes.append("bio")
    if profile_changes:
        profile.save(update_fields=profile_changes)
