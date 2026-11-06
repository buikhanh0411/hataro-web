from datetime import date
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from apps.products.models import (
    Product,
    ProductImage,
    ProductSpec,
    ProductChangelog,
    ProductComment
)


class Command(BaseCommand):
    help = "Seed initial real-world projects for Hataro portfolio"

    def handle(self, *args, **options):
        self.stdout.write("Bắt đầu nạp dữ liệu dự án Hataro...")

        # 1. Tạo superuser nếu chưa có
        admin_user, _ = User.objects.get_or_create(
            username="hataro",
            defaults={"email": "hataro@example.com"}
        )
        if not admin_user.has_usable_password():
            admin_user.set_password("admin123")
            admin_user.save()

        # 2. Xóa dữ liệu cũ nếu có
        Product.objects.all().delete()

        # Dự án 1: SePay Gateway Hub (Paid)
        p1 = Product.objects.create(
            title="SePay Gateway Hub",
            slug="sepay-gateway-hub",
            tag="PAYMENT",
            status="LIVE",
            status_type="success",
            is_paid=True,
            price=299000,
            short_description="Hệ thống tích hợp cổng thanh toán tự động VietQR và SePay qua Webhook xử lý giao dịch thời gian thực.",
            detailed_content="""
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
            demo_url="https://sepay.vn",
            github_url="https://github.com/bui-khanh/sepay-gateway-hub",
            order=1
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p1, spec_key="Ngôn ngữ & Runtime", spec_value="Python 3.14", order=1),
            ProductSpec(product=p1, spec_key="Framework Backend", spec_value="Django 6.1 + DRF", order=2),
            ProductSpec(product=p1, spec_key="Phương thức thanh toán", spec_value="VietQR PRO, Webhook Callback", order=3),
            ProductSpec(product=p1, spec_key="Bảo mật giao dịch", spec_value="HMAC SHA256 Signature Check", order=4),
            ProductSpec(product=p1, spec_key="Tốc độ xử lý", spec_value="< 45ms per webhook", order=5),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p1, version="v1.0.0", release_date=date(2026, 8, 15), notes="Khởi tạo kiến trúc xử lý Webhook SePay và đối soát đơn hàng."),
            ProductChangelog(product=p1, version="v1.1.0", release_date=date(2026, 9, 20), notes="Bổ sung hàng đợi Redis Celery cho các giao dịch cao điểm."),
            ProductChangelog(product=p1, version="v1.2.0", release_date=date(2026, 10, 25), notes="Tối ưu hóa bộ lọc tra cứu lịch sử chuyển khoản."),
        ])
        ProductComment.objects.create(
            product=p1,
            user=admin_user,
            content="Module thanh toán này hoạt động rất ổn định cho các nền tảng bán khóa học và dịch vụ số!"
        )

        # Dự án 2: Conway's Game of Life
        p2 = Product.objects.create(
            title="Conway's Game of Life Matrix",
            slug="conway-game-of-life",
            tag="CORE",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Mô phỏng toán học trò chơi cuộc sống Conway trên lưới canvas 96x96 pixel kết hợp hiệu ứng phân tử.",
            detailed_content="""
### Giới Thiệu
Trò chơi Cuộc sống (Game of Life) do nhà toán học John Conway sáng tạo vào năm 1970. Đây là một trò chơi không người chơi (zero-player game), trong đó sự tiến hóa của hệ thống được quyết định hoàn toàn bởi trạng thái ban đầu.

### Kỹ Thuật Lập Trình
- Thuật toán duyệt lưới tế bào ma trận 96x96 chạy ở tốc độ 11 FPS.
- Sử dụng công nghệ HTML5 Canvas kết hợp TypeScript.
- Chuyển đổi trạng thái mượt mà từ ô tế bào ngẫu nhiên thành ma trận logo Bùi Khanh (Hataro) và mã QR cá nhân.
            """.strip(),
            demo_url="https://hataro.dev",
            github_url="https://github.com/bui-khanh/hataro-web",
            order=2
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p2, spec_key="Độ phân giải mô phỏng", spec_value="96 x 96 Cells", order=1),
            ProductSpec(product=p2, spec_key="Tần số khung hình", spec_value="11 FPS", order=2),
            ProductSpec(product=p2, spec_key="Frontend Stack", spec_value="React 19, TypeScript, Canvas API", order=3),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p2, version="v1.0.0", release_date=date(2026, 10, 1), notes="Xây dựng engine mô phỏng Conway Life rules chuẩn."),
            ProductChangelog(product=p2, version="v1.1.0", release_date=date(2026, 11, 2), notes="Tích hợp hạt phân tử biến hình thành Avatar Logo."),
        ])

        # Dự án 3: Particle Swarm QR Engine
        p3 = Product.objects.create(
            title="Particle Swarm QR Engine",
            slug="particle-swarm-qr",
            tag="GRAPHICS",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Thuật toán biến hình đàn hạt phân tử nội suy bậc ba (Cubic Ease-Out) tái tạo mã QR quét trực tiếp bằng camera.",
            detailed_content="""
### Ý Tưởng Độc Đáo
Tận dụng tọa độ các pixel của mã QR 87x87 để tạo lực hút điều hướng hàng nghìn hạt phân tử bay tự do tụ lại thành mã QR hoàn chỉnh, cho phép người dùng quét bằng điện thoại thật với bộ đếm ngược 10 giây tự chuyển hướng.
            """.strip(),
            demo_url="https://hataro.dev",
            order=3
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p3, spec_key="Kích thước mã QR", spec_value="87 x 87 Module Grid (91% frame)", order=1),
            ProductSpec(product=p3, spec_key="Hàm nội suy", spec_value="Cubic Ease-Out Particle Swarm", order=2),
            ProductSpec(product=p3, spec_key="Tự động chuyển hướng", spec_value="10s Countdown Bar", order=3),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p3, version="v1.0.0", release_date=date(2026, 10, 15), notes="Hoàn thiện thuật toán hạt và tái tạo mã QR hợp lệ."),
        ])

        # Dự án 4: Mars LED Display Showcase
        p4 = Product.objects.create(
            title="Mars LED Display Control Hub",
            slug="mars-led-display-hub",
            tag="HARDWARE",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Hệ thống quản lý và trình diễn các công trình màn hình LED P2/P3 trong nhà và ngoài trời cho các cơ quan, trường học.",
            detailed_content="""
### Thực Tế Triển Khai
Hệ thống trình chiếu và quản lý hiển thị các công trình màn hình LED P2 Indoor tại Trường mầm non Sơn Đồng và UBND Thị xã Sơn Tây, tích hợp tùy biến giao diện Flatsome Child và tối ưu hóa trải nghiệm người dùng.
            """.strip(),
            demo_url="https://marsvietnam.com",
            order=4
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p4, spec_key="Dòng màn hình", spec_value="LED P2, P2.5, P3 Indoor / Outdoor", order=1),
            ProductSpec(product=p4, spec_key="Hạ tầng điều khiển", spec_value="Novastar Controller / WordPress Engine", order=2),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p4, version="v1.0.0", release_date=date(2026, 9, 23), notes="Bàn giao công trình phòng hội đồng trường mầm non."),
            ProductChangelog(product=p4, version="v1.1.0", release_date=date(2026, 11, 3), notes="Triển khai màn hình LED tại UBND thị xã Sơn Tây."),
        ])

        # Dự án 5: LAN Sentinel Probe
        p5 = Product.objects.create(
            title="LAN Sentinel Probe",
            slug="lan-device-discovery",
            tag="NETWORK",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Công cụ quét mạng cục bộ siêu tốc, phát hiện thiết bị và kiểm tra cổng mở trong LAN.",
            detailed_content="""
### Tổng Quan
LAN Sentinel Probe là giải pháp quét mạng nội bộ được viết bằng Golang tối ưu goroutine song song, gửi các gói tin ICMP Echo Request và ARP Ping nhằm lập bản đồ thiết bị trong dải subnet.

### Tính Năng Nổi Bật
- **Quét Subnet /24 dưới 800ms**: Tận dụng worker pool đa luồng.
- **Tra cứu MAC OUI**: Tự động nhận diện nhà sản xuất thiết bị (Apple, Intel, Raspberry Pi, TP-Link).
- **Phát hiện cổng nguy hiểm**: Quét nhanh các cổng SSH, RDP, SMB và Telnet mở trái phép.
            """.strip(),
            demo_url="https://github.com/buikhanh0411",
            github_url="https://github.com/buikhanh0411",
            order=5
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p5, spec_key="Ngôn ngữ phát triển", spec_value="Go 1.23 + Raw Sockets", order=1),
            ProductSpec(product=p5, spec_key="Giao thức hỗ trợ", spec_value="ARP, ICMP, TCP SYN Scan", order=2),
            ProductSpec(product=p5, spec_key="Tốc độ quét mạng", spec_value="< 800ms per /24 subnet", order=3),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p5, version="v1.0.0", release_date=date(2026, 8, 10), notes="Phát hành phiên bản CLI ban đầu với ICMP ping sweep."),
            ProductChangelog(product=p5, version="v1.2.0", release_date=date(2026, 10, 18), notes="Bổ sung ARP scanner và bảng tra cứu MAC OUI offline."),
        ])

        # Dự án 6: Telegram Sentinel
        p6 = Product.objects.create(
            title="Telegram Sentinel Bot",
            slug="telegram-sentinel",
            tag="BOT",
            status="RELEASE",
            status_type="neutral",
            is_paid=False,
            price=0,
            short_description="Bot thông báo biến động giao dịch ngân hàng và cảnh báo bảo mật hạ tầng qua Telegram.",
            detailed_content="""
### Giới Thiệu
Bot bảo vệ và tự động hóa cảnh báo hạ tầng server, kết nối trực tiếp với Webhook thanh toán để thông báo cho admin ngay khi có giao dịch hoặc phát hiện truy cập bất thường.
            """.strip(),
            demo_url="https://github.com/buikhanh0411",
            github_url="https://github.com/buikhanh0411",
            order=6
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p6, spec_key="Framework", spec_value="Python Asyncio / python-telegram-bot", order=1),
            ProductSpec(product=p6, spec_key="Độ trễ thông báo", spec_value="< 200ms", order=2),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p6, version="v1.0.0", release_date=date(2026, 7, 5), notes="Khởi tạo bot với command quản trị và thông báo biến động số dư."),
        ])

        # Dự án 7: VietQR Generator CLI
        p7 = Product.objects.create(
            title="VietQR Generator CLI",
            slug="vietqr-generator",
            tag="CLI TOOL",
            status="LIVE",
            status_type="success",
            is_paid=False,
            price=0,
            short_description="Tạo mã QR chuyển khoản ngân hàng chuẩn Napas 247 trực tiếp từ terminal Linux/macOS.",
            detailed_content="""
### Tính Năng
Công cụ dòng lệnh tạo mã QR chuyển khoản chuẩn Napas (EMVCo QR) hiển thị trực tiếp bằng ký tự ANSI trên terminal hoặc xuất file PNG độ phân giải cao.
            """.strip(),
            demo_url="https://github.com/buikhanh0411",
            github_url="https://github.com/buikhanh0411",
            order=7
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p7, spec_key="Chuẩn mã hóa", spec_value="EMVCo QR / Napas 247 Specification", order=1),
            ProductSpec(product=p7, spec_key="Định dạng xuất", spec_value="Terminal ANSI ASCII, PNG, SVG", order=2),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p7, version="v1.0.0", release_date=date(2026, 6, 12), notes="Hỗ trợ đầy đủ danh sách 40+ ngân hàng Việt Nam."),
        ])

        # Dự án 8: Hataro OS UI
        p8 = Product.objects.create(
            title="Hataro OS UI",
            slug="hataro-os-ui",
            tag="FRONTEND",
            status="ACTIVE",
            status_type="warning",
            is_paid=False,
            price=0,
            short_description="Giao diện cá nhân phong cách Nothing Phone: khổ 720px, LED grid toy, Water.css aesthetic.",
            detailed_content="""
### Triết Lý Thiết Kế
Hataro OS UI lấy cảm hứng từ ngôn ngữ tối giản Nothing OS và Water.css: khổ giao diện chuẩn 720px, lưới ma trận hạt điểm, bảng màu tối dịu mắt và hiệu ứng tương tác vật lý.
            """.strip(),
            demo_url="https://hataro.dev",
            github_url="https://github.com/buikhanh0411",
            order=8
        )
        ProductSpec.objects.bulk_create([
            ProductSpec(product=p8, spec_key="Tech Stack", spec_value="React 19, TypeScript, Tailwind v4", order=1),
            ProductSpec(product=p8, spec_key="Aesthetic", spec_value="Nothing OS / Water.css Dot Matrix", order=2),
        ])
        ProductChangelog.objects.bulk_create([
            ProductChangelog(product=p8, version="v1.0.0", release_date=date(2026, 11, 1), notes="Ra mắt giao diện portfolio Nothing OS."),
        ])

        self.stdout.write(self.style.SUCCESS(f"Nạp dữ liệu thành công {Product.objects.count()} dự án thực tế!"))
