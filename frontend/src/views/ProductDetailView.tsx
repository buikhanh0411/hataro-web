import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Tag, ShieldCheck, CreditCard, Sparkles } from 'lucide-react';
import { ProductDetailItem } from '../types';
import { ImageGallery } from '../components/products/ImageGallery';
import { SpecTable } from '../components/products/SpecTable';
import { ChangelogTimeline } from '../components/products/ChangelogTimeline';
import { CommentSection } from '../components/products/CommentSection';
import { PROJECTS as DEFAULT_PROJECTS } from '../data/projects';

interface ProductDetailViewProps {
  apiBaseUrl: string;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({ apiBaseUrl }) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [product, setProduct] = useState<ProductDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
        // Fallback sang danh sách dự án tĩnh nếu backend chưa có slug này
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
  }, [slug, apiBaseUrl]);

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-4 font-mono">
        <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
        <span className="text-xs text-[var(--text-muted)]">Đang tải chi tiết dự án...</span>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-8 rounded-xl border border-dashed border-red-500/50 bg-[var(--bg-card)] text-center space-y-4 font-mono">
        <div className="text-red-400 text-sm font-bold">404 - KHÔNG TÌM THẤY DỰ ÁN</div>
        <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
          {error || 'Sản phẩm bạn đang tìm kiếm không tồn tại hoặc đã bị thay đổi đường dẫn.'}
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

  const statusColor =
    product.status_type === 'success' || product.statusType === 'success'
      ? 'text-emerald-500 border-emerald-500/30 bg-emerald-500/10'
      : product.status_type === 'warning' || product.statusType === 'warning'
      ? 'text-amber-500 border-amber-500/30 bg-amber-500/10'
      : 'text-[var(--text-muted)] border-[var(--border-main)] bg-[var(--bg-subtle)]';

  const formattedPrice =
    product.price && product.price > 0
      ? `${Number(product.price).toLocaleString('vi-VN')} ₫`
      : 'MIỄN PHÍ';

  return (
    <div className="space-y-6 animate-page-slide-in-right">
      {/* Nút Quay Lại */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)] font-mono text-xs">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all group cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
          <span>Danh sách dự án</span>
        </Link>
        <div className="text-[var(--text-muted)] text-[10px] hidden sm:block">
          HATARO CATALOG / {product.slug}
        </div>
      </div>

      {/* Hero Header Sản Phẩm */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-card)] shadow-sm space-y-4">
        {/* Badges Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase font-semibold flex items-center gap-1">
              <Tag className="w-3 h-3" />
              {product.tag}
            </span>
            <span className={`px-2 py-0.5 rounded border font-semibold flex items-center gap-1 ${statusColor}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {product.status}
            </span>
          </div>

          {/* Pricing Badge */}
          <div className="flex items-center gap-1.5">
            {product.is_paid ? (
              <span className="px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-400 font-bold tracking-wide flex items-center gap-1.5 text-xs shadow-xs">
                <CreditCard className="w-3.5 h-3.5" />
                {formattedPrice}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-bold tracking-wide flex items-center gap-1.5 text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                FREE OPEN SOURCE
              </span>
            )}
          </div>
        </div>

        {/* Title & Short Description */}
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-heading)] tracking-tight">
            {product.name || product.title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed font-sans">
            {product.short_description || product.description}
          </p>
        </div>

        {/* Action Buttons (Demo, GitHub) */}
        <div className="pt-2 flex flex-wrap items-center gap-3 font-mono text-xs">
          {product.demo_url && (
            <a
              href={product.demo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold transition-all shadow-sm group cursor-pointer"
            >
              <span>Trải nghiệm Demo</span>
              <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          )}
          {product.github_url && (
            <a
              href={product.github_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] hover:text-[var(--text-heading)] transition-all group cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
              <span>Mã nguồn GitHub</span>
            </a>
          )}
          {product.is_paid && (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[var(--border-main)] text-[10px] text-[var(--text-muted)] bg-[var(--bg-subtle)]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Thanh toán tự động qua SePay (Sắp ra mắt)</span>
            </div>
          )}
        </div>
      </div>

      {/* Bộ Sưu Tập Ảnh Chụp Màn Hình (nếu có) */}
      {product.images && product.images.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
            Hình ảnh giao diện & Minh họa
          </h3>
          <ImageGallery images={product.images} title={product.name || product.title} />
        </section>
      )}

      {/* Nội Dung Chi Tiết (Detailed Content) */}
      {product.detailed_content && (
        <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-5 shadow-sm space-y-3 font-sans text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
          <h3 className="text-xs font-mono font-bold text-[var(--text-heading)] uppercase tracking-wider pb-2 border-b border-[var(--border-main)] flex items-center gap-2">
            Giới thiệu chi tiết & Hướng dẫn
          </h3>
          <div className="whitespace-pre-line font-mono text-xs sm:text-[13px] leading-relaxed text-[var(--text-main)]">
            {product.detailed_content}
          </div>
        </div>
      )}

      {/* Thông Số Kỹ Thuật (Specs) */}
      <SpecTable specs={product.specs || []} />

      {/* Lịch Sử Cập Nhật Phiên Bản (Changelog) */}
      <ChangelogTimeline changelogs={product.changelogs || []} />

      {/* Khung Bình Luận & Thảo Luận */}
      <CommentSection
        slug={product.slug}
        comments={product.comments || []}
        apiBaseUrl={apiBaseUrl}
      />
    </div>
  );
};
