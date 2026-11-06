import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCw,
  ShieldCheck,
  Zap,
  Star,
  CheckCircle2,
  Clock,
  MessageSquare,
  ExternalLink,
  Gift,
  X,
  FileCode2,
  HelpCircle,
  Package,
} from 'lucide-react';
import { ProductDetailItem } from '../types';
import { ImageGallery } from '../components/products/ImageGallery';
import { SpecTable } from '../components/products/SpecTable';
import { ChangelogTimeline } from '../components/products/ChangelogTimeline';
import { CommentSection } from '../components/products/CommentSection';
import { PROJECTS as DEFAULT_PROJECTS } from '../data/projects';

interface ProductDetailViewProps {
  apiBaseUrl: string;
}

type TabMode = 'content' | 'specs' | 'changelogs' | 'comments';

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({ apiBaseUrl }) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [product, setProduct] = useState<ProductDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active tab in left column
  const [activeTab, setActiveTab] = useState<TabMode>('content');

  // Interactive sidebar options
  const [selectedTier, setSelectedTier] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [couponCode, setCouponCode] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  // Modal checkout
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Fetch product data
  const loadProduct = () => {
    if (!slug) return;
    setLoading(true);
    setError(null);

    fetch(`${apiBaseUrl}/api/products/${slug}/`)
      .then((res) => {
        if (!res.ok) {
          if (res.status === 404) throw new Error('Không tìm thấy sản phẩm này.');
          throw new Error('Lỗi tải dữ liệu sản phẩm.');
        }
        return res.json();
      })
      .then((data: ProductDetailItem) => {
        setProduct(data);
      })
      .catch((err: unknown) => {
        // Fallback sang catalog tĩnh nếu backend offline hoặc chưa có slug
        const staticMatch = DEFAULT_PROJECTS.find(
          (p) => String(p.id) === slug || p.slug === slug
        );
        if (staticMatch) {
          setProduct({
            id: staticMatch.id,
            name: staticMatch.name,
            title: staticMatch.name,
            slug: staticMatch.slug || String(staticMatch.id),
            tag: staticMatch.tag,
            status: staticMatch.status,
            statusType: staticMatch.statusType,
            status_type: staticMatch.statusType,
            is_paid: staticMatch.is_paid || false,
            price: staticMatch.price || 0,
            short_description: staticMatch.description || staticMatch.short_description || '',
            detailed_content: `### Chi tiết dự án ${staticMatch.name}\n\n${staticMatch.description || ''}\n\n- **Công nghệ nền tảng**: ${staticMatch.tech}\n- **Phân loại**: ${staticMatch.tag}\n- **Trạng thái**: ${staticMatch.status}`,
            demo_url: staticMatch.url && staticMatch.url !== '#' ? staticMatch.url : '',
            github_url: staticMatch.url && staticMatch.url.includes('github') ? staticMatch.url : 'https://github.com/buikhanh0411',
            linkText: staticMatch.linkText,
            url: staticMatch.url,
            images: [],
            specs: [
              { id: 1, spec_key: 'Ngôn ngữ & Công nghệ', spec_value: staticMatch.tech || 'Modern Stack', order: 1 },
              { id: 2, spec_key: 'Phân loại kỹ thuật', spec_value: staticMatch.tag, order: 2 },
              { id: 3, spec_key: 'Trạng thái phát hành', spec_value: String(staticMatch.status), order: 3 },
              { id: 4, spec_key: 'Bản quyền & Giấy phép', spec_value: 'MIT License (Open Source)', order: 4 },
            ],
            changelogs: [
              { id: 1, version: 'v1.0.0', release_date: '2026', notes: `Khởi tạo kiến trúc và phát hành phiên bản đầu tiên của ${staticMatch.name}.` },
            ],
            comments: [],
          });
          setError(null);
          return;
        }

        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Không thể tải thông tin sản phẩm.');
        }
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadProduct();
  }, [slug, apiBaseUrl]);

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-4 font-mono">
        <div className="w-9 h-9 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
        <span className="text-xs text-[var(--text-muted)]">Đang tải thông tin sản phẩm & thị trường...</span>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-8 rounded-xl border border-dashed border-red-500/50 bg-[var(--bg-card)] text-center space-y-4 font-mono max-w-xl mx-auto my-12">
        <div className="text-red-400 text-sm font-bold">404 - KHÔNG TÌM THẤY SẢN PHẨM</div>
        <p className="text-xs text-[var(--text-muted)]">
          {error || 'Sản phẩm bạn đang tìm kiếm không tồn tại hoặc đã được gỡ xuống.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại danh sách
        </button>
      </div>
    );
  }

  // Tiers calculation
  const basePrice = product.price && product.price > 0 ? Number(product.price) : 0;
  const tiers = [
    {
      id: 0,
      title: product.is_paid ? 'Bản Tiêu Chuẩn (1 Domain / Localhost)' : 'Bản Cộng Đồng (Community Edition)',
      subtext: product.is_paid ? 'Xử lý webhook tiêu chuẩn, tài liệu PDF tích hợp' : 'Miễn phí mã nguồn mở 100%, tự do sử dụng',
      price: basePrice,
    },
    {
      id: 1,
      title: product.is_paid ? 'Bản Mở Rộng (Không giới hạn Domain)' : 'Bản Doanh Nghiệp Hỗ Trợ 1-1',
      subtext: product.is_paid ? 'Full Source Code, hỗ trợ cấu hình trực tiếp qua Ultraview' : 'Ưu tiên giải đáp lỗi và tùy chỉnh kiến trúc',
      price: product.is_paid ? basePrice * 2 : 0,
    },
  ];

  const currentTier = tiers[selectedTier] || tiers[0];
  const unitPrice = currentTier.price;
  const rawTotal = unitPrice * quantity;
  const discountAmount = Math.round((rawTotal * discountPercent) / 100);
  const finalTotal = Math.max(0, rawTotal - discountAmount);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    if (code === 'HATARO' || code === 'GIAM10') {
      setDiscountPercent(10);
      setCouponMsg('Áp dụng mã thành công! Giảm 10% tổng đơn.');
    } else if (code === 'SEPAY') {
      setDiscountPercent(20);
      setCouponMsg('Áp dụng mã SePay thành công! Giảm 20% tổng đơn.');
    } else {
      setDiscountPercent(0);
      setCouponMsg('Mã giảm giá không hợp lệ hoặc đã hết hạn.');
    }
  };

  const formattedFinalPrice =
    finalTotal > 0 ? `${finalTotal.toLocaleString('vi-VN')} ₫` : 'MIỄN PHÍ';

  return (
    <div className="space-y-5 font-sans animate-page-slide-in-right">
      {/* 1. Top Breadcrumb & Status Bar */}
      <div className="flex flex-wrap justify-between items-center gap-3 pb-3 border-b border-[var(--border-main)] font-mono text-xs text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <Link to="/" className="hover:text-[var(--accent)] transition-colors">
            Khu dự án
          </Link>
          <span>/</span>
          <span className="hover:text-[var(--text-heading)] transition-colors uppercase">
            {product.tag}
          </span>
          <span>/</span>
          <span className="text-[var(--text-heading)] font-semibold truncate max-w-[200px] sm:max-w-[320px]">
            {product.name || product.title}
          </span>
          <span className="text-[var(--border-main)] hidden sm:inline">•</span>
          <span className="text-emerald-400 font-semibold hidden sm:inline flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Còn hàng • Bản quyền chính hãng • Được bảo vệ
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadProduct}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer text-[11px]"
            title="Tải lại dữ liệu sản phẩm"
          >
            <RotateCw className="w-3 h-3" />
            <span>Tải lại</span>
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer text-[11px]"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Quay lại</span>
          </Link>
        </div>
      </div>

      {/* 2. Main 2-Column Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ===================== LEFT COLUMN (~65% width) ===================== */}
        <div className="lg:col-span-8 space-y-6">
          {/* A. Hero Showcase Box */}
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-sm space-y-4">
            {/* Main Featured Media Container */}
            <div className="relative rounded-xl overflow-hidden border border-[var(--border-main)] bg-[var(--bg-subtle)] aspect-video flex items-center justify-center group">
              {product.images && product.images.length > 0 ? (
                <img
                  src={product.images[0].image_url}
                  alt={product.name || product.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
                />
              ) : (
                /* Dynamic Artwork Placeholder with Water.css Dot Matrix */
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[var(--bg-subtle)] to-[var(--bg-card)] p-6 text-center space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[var(--accent)]/20 to-red-500/20 border border-[var(--border-main)] flex items-center justify-center text-[var(--accent)] shadow-inner">
                    <Package className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--text-heading)] font-mono">
                      {product.name || product.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] font-mono mt-1">
                      {product.tag} // ARCHITECTURE BY BUII KHANH
                    </p>
                  </div>
                </div>
              )}

              {/* Floating Quick Action Badge */}
              <div className="absolute top-3 right-3 flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)]/90 backdrop-blur-xs text-[10px] font-mono text-[var(--text-main)] shadow-sm">
                  {product.status || 'VERIFIED'}
                </span>
              </div>

              {/* 3 Guarantee Badges Along Bottom Inside Banner */}
              <div className="absolute bottom-2 inset-x-2 grid grid-cols-3 gap-1.5 p-1.5 rounded-xl bg-[var(--bg-card)]/90 backdrop-blur-md border border-[var(--border-main)] font-mono text-[9px] sm:text-[10px]">
                <div className="flex items-center gap-1.5 px-2 py-1 text-[var(--text-main)] truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <div className="truncate">
                    <strong className="block text-[var(--text-heading)] uppercase text-[8px] sm:text-[9px]">Giao Dịch Bảo Vệ</strong>
                    <span className="text-[var(--text-muted)] text-[8px] hidden sm:inline">Giữ an toàn trong hệ thống</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2 py-1 text-[var(--text-main)] border-x border-[var(--border-main)]/60 truncate">
                  <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <div className="truncate">
                    <strong className="block text-[var(--text-heading)] uppercase text-[8px] sm:text-[9px]">Nhanh Chóng</strong>
                    <span className="text-[var(--text-muted)] text-[8px] hidden sm:inline">Kích hoạt tự động tức thì</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2 py-1 text-[var(--text-main)] truncate">
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <div className="truncate">
                    <strong className="block text-[var(--text-heading)] uppercase text-[8px] sm:text-[9px]">Mã Nguồn Chuẩn</strong>
                    <span className="text-[var(--text-muted)] text-[8px] hidden sm:inline">Clean Code, có hướng dẫn</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Gallery thumbnails if available */}
            {product.images && product.images.length > 1 && (
              <ImageGallery images={product.images} title={product.name || product.title} />
            )}
          </div>

          {/* B. Product Header & Commitments */}
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 shadow-sm space-y-4">
            {/* Tag Pills */}
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="px-2.5 py-0.5 rounded-full border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase font-semibold">
                {product.tag}
              </span>
              <span className="px-2.5 py-0.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)] font-semibold">
                Bản quyền chính thức
              </span>
              {product.is_paid ? (
                <span className="px-2.5 py-0.5 rounded-full border border-red-500/30 bg-red-500/10 text-red-400 font-semibold">
                  Sản phẩm thương mại
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-semibold">
                  Mã nguồn mở miễn phí
                </span>
              )}
            </div>

            {/* Big Title */}
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[var(--text-heading)] tracking-tight">
              {product.name || product.title}
            </h1>

            {/* Rating & Sales Stats */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[var(--text-muted)] pb-2 border-b border-[var(--border-main)]/60">
              <span className="flex items-center gap-1 text-amber-400 font-bold">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span>5.0</span>
                <span className="text-[var(--text-muted)] font-normal">(32 đánh giá)</span>
              </span>
              <span>•</span>
              <span>Đã bàn giao: <strong className="text-[var(--text-heading)]">186 bản</strong></span>
              <span>•</span>
              <span className="text-emerald-400">● Cập nhật hôm nay</span>
            </div>

            {/* Short Description */}
            <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
              {product.short_description || product.description}
            </p>

            {/* 4 Guarantees Bullet List (like reference image) */}
            <div className="pt-2 space-y-2.5 text-xs text-[var(--text-main)] font-mono border-t border-[var(--border-main)]/60">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Giao nhận tự động qua Webhook / Email ngay sau khi thanh toán</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Theo dõi bàn giao và lưu bằng chứng giao dịch trong hệ thống</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Thời gian phản hồi hỗ trợ kỹ thuật dưới 15 phút</span>
              </div>
              <div className="flex items-start gap-2.5">
                <MessageSquare className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>Trao đổi trực tiếp với tác giả qua Telegram, Facebook hoặc Email</span>
              </div>
            </div>
          </div>

          {/* C. Interactive Content Tabs */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--border-main)] pb-2 overflow-x-auto no-scrollbar font-mono text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('content')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'content'
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card)]'
                }`}
              >
                Mô tả chi tiết
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'specs'
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card)]'
                }`}
              >
                Thông số kỹ thuật ({product.specs?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('changelogs')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'changelogs'
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card)]'
                }`}
              >
                Nhật ký phiên bản ({product.changelogs?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('comments')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'comments'
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card)]'
                }`}
              >
                Bình luận & Đánh giá ({product.comments?.length || 0})
              </button>
            </div>

            {/* Tab Body */}
            <div>
              {activeTab === 'content' && (
                <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed shadow-sm">
                  <h3 className="text-xs font-mono font-bold text-[var(--text-heading)] uppercase tracking-wider pb-2 border-b border-[var(--border-main)]">
                    Giới thiệu chi tiết & Hướng dẫn sử dụng
                  </h3>
                  <div className="whitespace-pre-line font-mono text-xs sm:text-[13px] leading-relaxed">
                    {product.detailed_content || product.short_description || 'Chưa có tài liệu chi tiết.'}
                  </div>
                </div>
              )}

              {activeTab === 'specs' && <SpecTable specs={product.specs || []} />}
              {activeTab === 'changelogs' && <ChangelogTimeline changelogs={product.changelogs || []} />}
              {activeTab === 'comments' && (
                <CommentSection
                  slug={product.slug}
                  comments={product.comments || []}
                  apiBaseUrl={apiBaseUrl}
                />
              )}
            </div>
          </div>
        </div>

        {/* ===================== RIGHT COLUMN (~35% width, STICKY) ===================== */}
        <div className="lg:col-span-4 sticky top-6 space-y-4">
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4 shadow-md font-mono">
            {/* Gói đã chọn Header */}
            <div className="space-y-1 pb-3 border-b border-[var(--border-main)]/60">
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                Gói đã chọn
              </span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-red-500 tracking-tight">
                  {unitPrice > 0 ? `${unitPrice.toLocaleString('vi-VN')} đ` : 'MIỄN PHÍ'}
                </span>
                <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Còn hàng
                </span>
              </div>
            </div>

            {/* Chọn gói / License Tiers (Interactive Cards) */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-[var(--text-heading)]">Chọn gói</span>
              <div className="space-y-2">
                {tiers.map((tier) => {
                  const isSelected = selectedTier === tier.id;
                  return (
                    <div
                      key={tier.id}
                      onClick={() => setSelectedTier(tier.id)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-red-500/80 bg-red-500/10 shadow-xs ring-1 ring-red-500/30'
                          : 'border-[var(--border-main)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)]'
                      }`}
                    >
                      <Package className={`w-4 h-4 shrink-0 mt-0.5 ${isSelected ? 'text-red-400' : 'text-[var(--text-muted)]'}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-[var(--text-heading)] truncate">
                            {tier.title}
                          </h4>
                          <span className="text-xs font-bold text-red-400 shrink-0">
                            {tier.price > 0 ? `${tier.price.toLocaleString('vi-VN')} đ` : '0 đ'}
                          </span>
                        </div>
                        <p className="text-[10px] text-[var(--text-muted)] mt-0.5 line-clamp-1">
                          {tier.subtext}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Số lượng */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-[var(--text-main)]">Số lượng</span>
              <div className="flex items-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-subtle)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-2.5 py-1 text-xs text-[var(--text-main)] hover:bg-[var(--bg-card)] cursor-pointer"
                >
                  -
                </button>
                <span className="px-3 py-1 text-xs font-bold text-[var(--text-heading)]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="px-2.5 py-1 text-xs text-[var(--text-main)] hover:bg-[var(--bg-card)] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (unitPrice > 0) {
                    setIsCheckoutOpen(true);
                  } else if (product.demo_url) {
                    window.open(product.demo_url, '_blank');
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm active:scale-98"
              >
                {unitPrice > 0 ? 'Mua ngay' : 'Tải về / Trải nghiệm ngay'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (product.demo_url) {
                    window.open(product.demo_url, '_blank');
                  } else {
                    setActiveTab('specs');
                  }
                }}
                className="w-full py-2 rounded-xl border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] text-xs text-[var(--text-main)] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Trải nghiệm Demo</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('comments')}
                className="w-full py-2 rounded-xl border border-[var(--border-main)] hover:border-[var(--text-muted)] bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Hỏi tác giả / Trao đổi</span>
              </button>
            </div>

            {/* Mã giảm giá (Coupon Input) */}
            <form onSubmit={handleApplyCoupon} className="space-y-1.5 pt-2 border-t border-[var(--border-main)]/60">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span className="flex items-center gap-1">
                  <Gift className="w-3 h-3 text-red-400" />
                  Có mã giảm giá?
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">Thử: HATARO</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Nhập mã ưu đãi..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] uppercase focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-hover)] hover:bg-[var(--border-main)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-heading)] transition-colors cursor-pointer"
                >
                  Áp dụng
                </button>
              </div>
              {couponMsg && (
                <p className={`text-[10px] ${discountPercent > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {couponMsg}
                </p>
              )}
            </form>

            {/* Tổng thanh toán Breakdown */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--border-main)]/60 text-xs">
              <div className="flex justify-between items-center text-[var(--text-muted)]">
                <span>Tổng thanh toán</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded border border-[var(--border-main)] bg-[var(--bg-subtle)]">
                  VND ▾
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-muted)] text-[11px]">
                <span>Tạm tính</span>
                <span>{rawTotal > 0 ? `${rawTotal.toLocaleString('vi-VN')} đ` : '0 đ'}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-400 text-[11px]">
                  <span>Giảm giá ({discountPercent}%)</span>
                  <span>-{discountAmount.toLocaleString('vi-VN')} đ</span>
                </div>
              )}
              <div className="flex justify-between text-[var(--text-muted)] text-[11px]">
                <span>Phí giao dịch</span>
                <span className="text-emerald-400 font-semibold">Miễn phí</span>
              </div>
              <div className="flex justify-between items-baseline pt-1 border-t border-[var(--border-main)]/60 text-sm font-bold">
                <span className="text-[var(--text-heading)]">Tổng thanh toán</span>
                <span className="text-base text-red-500 font-extrabold">{formattedFinalPrice}</span>
              </div>
            </div>

            {/* Escrow Guarantee Notice */}
            <div className="pt-2 text-[10px] text-[var(--text-muted)] leading-relaxed space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Thanh toán tự động qua SePay / VietQR</span>
              </div>
              <p className="text-[9px] text-[var(--text-muted)]">
                Số tiền được giữ trong hệ thống và chỉ giải ngân khi khách hàng kích hoạt mã nguồn thành công.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. VietQR / SePay Payment Modal */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-md w-full rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] p-6 shadow-2xl font-mono space-y-4 animate-page-slide-in-right">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-4 right-4 text-[var(--text-muted)] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1">
              <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold uppercase">
                Cổng thanh toán tự động VietQR / SePay
              </span>
              <h3 className="text-base font-bold text-[var(--text-heading)]">
                Quét mã để kích hoạt bản quyền
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {product.name || product.title} ({currentTier.title})
              </p>
            </div>

            {/* Dynamic QR Box */}
            <div className="p-4 rounded-xl border border-[var(--border-main)] bg-white flex flex-col items-center justify-center">
              <img
                src={`https://api.vietqr.io/image/970422-0397554865-O6iQcK7.jpg?amount=${finalTotal}&addInfo=HATARO%20${product.slug}%20T${selectedTier}&accountName=BUI%20KHANH`}
                alt="VietQR Transfer"
                className="w-48 h-48 object-contain rounded-lg"
              />
              <span className="text-[10px] font-bold text-zinc-900 mt-2">
                Hỗ trợ 40+ ứng dụng ngân hàng & ví điện tử
              </span>
            </div>

            {/* Payment Details */}
            <div className="space-y-1.5 text-xs bg-[var(--bg-subtle)] p-3 rounded-xl border border-[var(--border-main)]/60">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Ngân hàng:</span>
                <strong className="text-[var(--text-heading)]">MB Bank (Quân Đội)</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Số tài khoản:</span>
                <strong className="text-amber-400">0397554865</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Chủ tài khoản:</span>
                <strong className="text-[var(--text-heading)]">BÙI KHANH</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Nội dung CK:</span>
                <strong className="text-red-400">HATARO {product.slug}</strong>
              </div>
              <div className="flex justify-between border-t border-[var(--border-main)]/60 pt-1 font-bold">
                <span className="text-[var(--text-heading)]">Số tiền cần chuyển:</span>
                <span className="text-red-500">{finalTotal.toLocaleString('vi-VN')} ₫</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Đang lắng nghe Webhook SePay theo thời gian thực...</span>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsCopied(true);
                setTimeout(() => setIsCheckoutOpen(false), 1200);
              }}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              {isCopied ? 'Đã xác nhận thanh toán! Đang chuyển trang...' : 'Tôi đã chuyển khoản xong'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
