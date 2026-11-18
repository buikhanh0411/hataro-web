from datetime import date

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand

from apps.tools.models import (
    Tool,
    ToolSpec,
    ToolChangelog,
    ToolComment,
)


# Bảng dữ liệu khởi tạo: thêm dự án mới chỉ cần thêm một entry vào list này.
# specs/changelogs được tạo với thứ tự tăng dần theo vị trí trong list.
SEED_TOOLS = [
    {
        "title": "SePay Gateway Hub",
        "slug": "sepay-gateway-hub",
        "tag": "PAYMENT",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": True,
        "price": 299000,
        "short_description": "Hệ thống tích hợp cổng thanh toán tự động VietQR và SePay qua Webhook xử lý giao dịch thời gian thực.",
        "detailed_content": """
### Tổng Quan Dự Án
SePay Gateway Hub là giải pháp tự động hóa thanh toán ngân hàng tại Việt Nam thông qua chuẩn quét mã VietQR và API Webhook của SePay.

### Tính Năng Nổi Bật
- **Xác thực chữ ký số**: Chống giả mạo webhook bằng mã HMAC SHA256.
- **Tự động đối soát**: Khớp mã giao dịch với đơn hàng trong vòng chưa đầy 2 giây.
- **Xử lý idempotent**: Đảm bảo không ghi trùng đơn khi webhook gửi lặp lại.
- **Hỗ trợ đa ngân hàng**: Vietcombank, Techcombank, MB Bank, ACB, VPBank...

### Hướng Dẫn Tích Hợp
Chỉ cần cấu hình API Token và Webhook URL trong file môi trường `.env`, hệ thống sẽ tự động lắng nghe và kích hoạt đơn hàng ngay khi tiền vào tài khoản.
            """.strip(),
        "github_url": "https://github.com/bui-khanh/sepay-gateway-hub",
        "specs": [
            ("Ngôn ngữ & Runtime", "Python 3.14"),
            ("Framework Backend", "Django 6.1 + DRF"),
            ("Phương thức thanh toán", "VietQR PRO, Webhook Callback"),
            ("Bảo mật giao dịch", "HMAC SHA256 Signature Check"),
            ("Tốc độ xử lý", "< 45ms per webhook"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 8, 15), "Khởi tạo kiến trúc xử lý Webhook SePay và đối soát đơn hàng."),
            ("v1.1.0", date(2026, 9, 20), "Bổ sung hàng đợi Redis Celery cho các giao dịch cao điểm."),
            ("v1.2.0", date(2026, 10, 25), "Tối ưu hóa bộ lọc tra cứu lịch sử chuyển khoản."),
        ],
        "comments": [
            "Module thanh toán này hoạt động rất ổn định cho các nền tảng bán khóa học và dịch vụ số!",
        ],
    },
    {
        "title": "Conway's Game of Life Matrix",
        "slug": "conway-game-of-life",
        "tag": "CORE",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": False,
        "price": 0,
        "short_description": "Mô phỏng toán học trò chơi cuộc sống Conway trên lưới canvas 96x96 pixel kết hợp hiệu ứng phân tử.",
        "detailed_content": """
### Giới Thiệu
Trò chơi Cuộc sống (Game of Life) do nhà toán học John Conway sáng tạo vào năm 1970. Đây là một trò chơi không người chơi (zero-player game), trong đó sự tiến hóa của hệ thống được quyết định hoàn toàn bởi trạng thái ban đầu.

### Kỹ Thuật Lập Trình
- Thuật toán duyệt lưới tế bào ma trận 96x96 chạy ở tốc độ 11 FPS.
- Sử dụng công nghệ HTML5 Canvas kết hợp TypeScript.
- Chuyển đổi trạng thái mượt mà từ ô tế bào ngẫu nhiên thành ma trận logo Hataro và mã QR cá nhân.
            """.strip(),
        "github_url": "https://github.com/bui-khanh/hataro-web",
        "specs": [
            ("Độ phân giải mô phỏng", "96 x 96 Cells"),
            ("Tần số khung hình", "11 FPS"),
            ("Frontend Stack", "React 19, TypeScript, Canvas API"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 10, 1), "Xây dựng engine mô phỏng Conway Life rules chuẩn."),
            ("v1.1.0", date(2026, 11, 2), "Tích hợp hạt phân tử biến hình thành Avatar Logo."),
        ],
    },
    {
        "title": "Particle Swarm QR Engine",
        "slug": "particle-swarm-qr",
        "tag": "GRAPHICS",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": False,
        "price": 0,
        "short_description": "Thuật toán biến hình đàn hạt phân tử nội suy bậc ba (Cubic Ease-Out) tái tạo mã QR quét trực tiếp bằng camera.",
        "detailed_content": """
### Ý Tưởng Độc Đáo
Tận dụng tọa độ các pixel của mã QR 87x87 để tạo lực hút điều hướng hàng nghìn hạt phân tử bay tự do tụ lại thành mã QR hoàn chỉnh, cho phép người dùng quét bằng điện thoại thật với bộ đếm ngược 10 giây tự chuyển hướng.
            """.strip(),
        "specs": [
            ("Kích thước mã QR", "87 x 87 Module Grid (91% frame)"),
            ("Hàm nội suy", "Cubic Ease-Out Particle Swarm"),
            ("Tự động chuyển hướng", "10s Countdown Bar"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 10, 15), "Hoàn thiện thuật toán hạt và tái tạo mã QR hợp lệ."),
        ],
    },
    {
        "title": "Mars LED Display Control Hub",
        "slug": "mars-led-display-hub",
        "tag": "HARDWARE",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": False,
        "price": 0,
        "short_description": "Hệ thống quản lý và trình diễn các công trình màn hình LED P2/P3 trong nhà và ngoài trời cho các cơ quan, trường học.",
        "detailed_content": """
### Thực Tế Triển Khai
Hệ thống trình chiếu và quản lý hiển thị các công trình màn hình LED P2 Indoor tại Trường mầm non Sơn Đồng và UBND Thị xã Sơn Tây, tích hợp tùy biến giao diện Flatsome Child và tối ưu hóa trải nghiệm người dùng.
            """.strip(),
        "specs": [
            ("Dòng màn hình", "LED P2, P2.5, P3 Indoor / Outdoor"),
            ("Hạ tầng điều khiển", "Novastar Controller / WordPress Engine"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 9, 23), "Bàn giao công trình phòng hội đồng trường mầm non."),
            ("v1.1.0", date(2026, 11, 3), "Triển khai màn hình LED tại UBND thị xã Sơn Tây."),
        ],
    },
    {
        "title": "LAN Sentinel Probe",
        "slug": "lan-device-discovery",
        "tag": "NETWORK",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": False,
        "price": 0,
        "short_description": "Công cụ quét mạng cục bộ siêu tốc, phát hiện thiết bị và kiểm tra cổng mở trong LAN.",
        "detailed_content": """
### Tổng Quan
LAN Sentinel Probe là giải pháp quét mạng nội bộ được viết bằng Golang tối ưu goroutine song song, gửi các gói tin ICMP Echo Request và ARP Ping nhằm lập bản đồ thiết bị trong dải subnet.

### Tính Năng Nổi Bật
- **Quét Subnet /24 dưới 800ms**: Tận dụng worker pool đa luồng.
- **Tra cứu MAC OUI**: Tự động nhận diện nhà sản xuất thiết bị (Apple, Intel, Raspberry Pi, TP-Link).
- **Phát hiện cổng nguy hiểm**: Quét nhanh các cổng SSH, RDP, SMB và Telnet mở trái phép.
            """.strip(),
        "github_url": "https://github.com/buikhanh0411",
        "specs": [
            ("Ngôn ngữ phát triển", "Go 1.23 + Raw Sockets"),
            ("Giao thức hỗ trợ", "ARP, ICMP, TCP SYN Scan"),
            ("Tốc độ quét mạng", "< 800ms per /24 subnet"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 8, 10), "Phát hành phiên bản CLI ban đầu với ICMP ping sweep."),
            ("v1.2.0", date(2026, 10, 18), "Bổ sung ARP scanner và bảng tra cứu MAC OUI offline."),
        ],
    },
    {
        "title": "Telegram Sentinel Bot",
        "slug": "telegram-sentinel",
        "tag": "BOT",
        "status": "RELEASE",
        "status_type": "neutral",
        "is_paid": False,
        "price": 0,
        "short_description": "Bot thông báo biến động giao dịch ngân hàng và cảnh báo bảo mật hạ tầng qua Telegram.",
        "detailed_content": """
### Giới Thiệu
Bot bảo vệ và tự động hóa cảnh báo hạ tầng server, kết nối trực tiếp với Webhook thanh toán để thông báo cho admin ngay khi có giao dịch hoặc phát hiện truy cập bất thường.
            """.strip(),
        "github_url": "https://github.com/buikhanh0411",
        "specs": [
            ("Framework", "Python Asyncio / python-telegram-bot"),
            ("Độ trễ thông báo", "< 200ms"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 7, 5), "Khởi tạo bot với command quản trị và thông báo biến động số dư."),
        ],
    },
    {
        "title": "VietQR Generator CLI",
        "slug": "vietqr-generator",
        "tag": "CLI TOOL",
        "status": "LIVE",
        "status_type": "success",
        "is_paid": False,
        "price": 0,
        "short_description": "Tạo mã QR chuyển khoản ngân hàng chuẩn Napas 247 trực tiếp từ terminal Linux/macOS.",
        "detailed_content": """
### Tính Năng
Công cụ dòng lệnh tạo mã QR chuyển khoản chuẩn Napas (EMVCo QR) hiển thị trực tiếp bằng ký tự ANSI trên terminal hoặc xuất file PNG độ phân giải cao.
            """.strip(),
        "github_url": "https://github.com/buikhanh0411",
        "specs": [
            ("Chuẩn mã hóa", "EMVCo QR / Napas 247 Specification"),
            ("Định dạng xuất", "Terminal ANSI ASCII, PNG, SVG"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 6, 12), "Hỗ trợ đầy đủ danh sách 40+ ngân hàng Việt Nam."),
        ],
    },
    {
        "title": "Hataro OS UI",
        "slug": "hataro-os-ui",
        "tag": "FRONTEND",
        "status": "ACTIVE",
        "status_type": "warning",
        "is_paid": False,
        "price": 0,
        "short_description": "Giao diện cá nhân phong cách Nothing Phone: khổ 720px, LED grid toy, Water.css aesthetic.",
        "detailed_content": """
### Triết Lý Thiết Kế
Hataro OS UI lấy cảm hứng từ ngôn ngữ tối giản Nothing OS và Water.css: khổ giao diện chuẩn 720px, lưới ma trận hạt điểm, bảng màu tối dịu mắt và hiệu ứng tương tác vật lý.
            """.strip(),
        "github_url": "https://github.com/buikhanh0411",
        "specs": [
            ("Tech Stack", "React 19, TypeScript, Tailwind v4"),
            ("Aesthetic", "Nothing OS / Water.css Dot Matrix"),
        ],
        "changelogs": [
            ("v1.0.0", date(2026, 11, 1), "Ra mắt giao diện portfolio Nothing OS."),
        ],
    },
]


class Command(BaseCommand):
    help = "Seed initial real-world projects for Hataro portfolio"

    def add_arguments(self, parser):
        parser.add_argument(
            "--no-flush",
            action="store_true",
            help="Không xóa dữ liệu Tool cũ trước khi seed.",
        )

    def handle(self, *args, **options):
        self.stdout.write("Bắt đầu nạp dữ liệu dự án Hataro...")

        # 1. Tạo superuser nếu chưa có
        admin_user, _ = User.objects.get_or_create(
            username="hataro",
            defaults={"email": "hataro@example.com"},
        )
        if not admin_user.has_usable_password():
            admin_user.set_password("admin123")
            admin_user.save()

        # 2. Xóa dữ liệu cũ nếu có (bỏ qua khi --no-flush)
        if not options["no_flush"]:
            Tool.objects.all().delete()
        elif Tool.objects.exists():
            self.stdout.write("Đã có dữ liệu, bỏ qua seed (--no-flush).")
            return

        # 3. Tạo từng dự án kèm specs / changelogs / comments
        for index, data in enumerate(SEED_TOOLS, start=1):
            tool = Tool.objects.create(
                title=data["title"],
                slug=data["slug"],
                tag=data["tag"],
                status=data["status"],
                status_type=data["status_type"],
                is_paid=data["is_paid"],
                price=data["price"],
                short_description=data["short_description"],
                detailed_content=data["detailed_content"],
                github_url=data.get("github_url", ""),
                order=index,
            )

            ToolSpec.objects.bulk_create([
                ToolSpec(tool=tool, spec_key=key, spec_value=value, order=spec_order)
                for spec_order, (key, value) in enumerate(data["specs"], start=1)
            ])

            ToolChangelog.objects.bulk_create([
                ToolChangelog(tool=tool, version=version, release_date=released, notes=notes)
                for version, released, notes in data["changelogs"]
            ])

            for content in data.get("comments", []):
                ToolComment.objects.create(tool=tool, user=admin_user, content=content)

        self.stdout.write(
            self.style.SUCCESS(f"Nạp dữ liệu thành công {Tool.objects.count()} dự án thực tế!")
        )
