import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  X,
  Package,
} from 'lucide-react';
import { ToolDetailItem } from '../types';
import { ImageGallery } from '../components/tools/ImageGallery';
import { SpecTable } from '../components/tools/SpecTable';
import { ChangelogTimeline } from '../components/tools/ChangelogTimeline';
import { CommentSection } from '../components/tools/CommentSection';
import { fetchTool } from '../api/tools';
import { ApiError } from '../api/client';
import { TOOLS as DEFAULT_TOOLS } from '../data/tools';
import { toTitleCase } from '../utils/text';

type TabMode = 'content' | 'specs' | 'changelogs' | 'comments';

export const ToolDetailView: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [product, setTool] = useState<ToolDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabMode>('content');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const loadTool = () => {
    if (!slug) return;
    setLoading(true);
    setError(null);

    fetchTool(slug)
      .then((data) => {
        setTool(data);
      })
      .catch((err: unknown) => {
        const staticMatch = DEFAULT_TOOLS.find(
          (p) => String(p.id) === slug || p.slug === slug
        );
        if (staticMatch) {
          setTool({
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
            github_url: staticMatch.url && staticMatch.url.includes('github') ? staticMatch.url : 'https://github.com/buikhanh0411',
            linkText: staticMatch.linkText,
            url: staticMatch.url,
            images: [],
            specs: [
              { id: 1, spec_key: 'Ngôn ngữ & Công nghệ', spec_value: staticMatch.tech || 'Modern Stack', order: 1 },
              { id: 2, spec_key: 'Phân loại kỹ thuật', spec_value: staticMatch.tag, order: 2 },
              { id: 3, spec_key: 'Trạng thái phát hành', spec_value: String(staticMatch.status), order: 3 },
            ],
            changelogs: [
              { id: 1, version: 'v1.0.0', release_date: '2026', notes: `Khởi tạo kiến trúc và phát hành phiên bản đầu tiên của ${staticMatch.name}.` },
            ],
            comments: [],
          });
          setError(null);
          return;
        }

        if (err instanceof ApiError && err.status === 404) {
          setError('Không tìm thấy sản phẩm này.');
        } else if (err instanceof Error) {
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
    loadTool();
  }, [slug]);

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center font-mono">
        <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-8 border border-[var(--border-main)] bg-[var(--bg-card)] text-center space-y-4 font-mono max-w-xl mx-auto my-12">
        <div className="text-sm font-bold text-[var(--text-heading)]">404</div>
        <p className="text-xs text-[var(--text-muted)]">
          {error || 'Sản phẩm không tồn tại.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại
        </button>
      </div>
    );
  }

  const unitPrice = product.price && product.price > 0 ? Number(product.price) : 0;

  const tabs: { key: TabMode; label: string }[] = [
    { key: 'content', label: 'Chi tiết' },
    { key: 'specs', label: `Thông số (${product.specs?.length || 0})` },
    { key: 'changelogs', label: `Nhật ký (${product.changelogs?.length || 0})` },
    { key: 'comments', label: `Bình luận (${product.comments?.length || 0})` },
  ];

  return (
    <div className="space-y-5 animate-page-slide-in-right">
      <div className="flex justify-between items-center gap-3 pb-3 border-b border-[var(--border-main)] font-mono text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-1.5 text-[11px] min-w-0">
          <Link to="/tools" className="hover:text-[var(--accent)] transition-colors shrink-0">
            Công cụ
          </Link>
          <span>/</span>
          <span className="text-[var(--text-heading)] font-semibold truncate">
            {product.name || product.title}
          </span>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[var(--border-main)] hover:border-[var(--accent)] text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer text-[11px] shrink-0"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Quay lại</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
            <div className="relative border border-[var(--border-main)] bg-[var(--bg-subtle)] aspect-video flex items-center justify-center">
              {product.images && product.images.length > 0 ? (
                <img
                  src={product.images[0].image_url}
                  alt={product.name || product.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <div className="w-14 h-14 border border-[var(--border-main)] flex items-center justify-center text-[var(--accent)]">
                    <Package className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-heading)] font-mono">
                    {product.name || product.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] font-mono tracking-wider">
                    {toTitleCase(product.tag)}
                  </p>
                </div>
              )}
            </div>

            {product.images && product.images.length > 1 && (
              <ImageGallery images={product.images} title={product.name || product.title} />
            )}
          </div>

          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="px-2 py-0.5 border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] font-semibold">
                {toTitleCase(product.tag)}
              </span>
              <span className={product.is_paid ? 'text-amber-400' : 'text-emerald-400'}>
                {product.is_paid
                  ? `${unitPrice.toLocaleString('vi-VN')} ₫`
                  : 'Miễn phí'}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-heading)] tracking-tight">
              {product.name || product.title}
            </h1>

            <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
              {product.short_description || product.description}
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-1 border-b border-[var(--border-main)] overflow-x-auto no-scrollbar font-mono text-xs">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-2 transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === tab.key
                      ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div>
              {activeTab === 'content' && (
                <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
                  <div className="whitespace-pre-line font-mono text-xs sm:text-[13px]">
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
                />
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4 font-mono">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-main)]">
              <span className="text-2xl font-bold text-[var(--text-heading)]">
                {unitPrice > 0 ? `${unitPrice.toLocaleString('vi-VN')} ₫` : 'Miễn phí'}
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                {toTitleCase(product.status)}
              </span>
            </div>

            <div className="space-y-2">
              {unitPrice > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(true)}
                  className="w-full py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-xs tracking-wider transition-colors cursor-pointer"
                >
                  Mua ngay
                </button>
              )}

              {product.github_url && (
                <a
                  href={product.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 border border-[var(--border-main)] hover:border-[var(--accent)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Source</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="relative max-w-md w-full border border-[var(--border-main)] bg-[var(--bg-card)] p-6 font-mono space-y-4 animate-page-slide-in-right">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-4 right-4 text-[var(--text-muted)] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-[var(--text-heading)]">
                Quét mã để thanh toán
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {product.name || product.title}
              </p>
            </div>

            <div className="p-4 border border-[var(--border-main)] bg-white flex flex-col items-center justify-center">
              <img
                src={`https://api.vietqr.io/image/970422-0397554865-O6iQcK7.jpg?amount=${unitPrice}&addInfo=HATARO%20${product.slug}&accountName=BUI%20KHANH`}
                alt="VietQR"
                className="w-48 h-48 object-contain"
              />
            </div>

            <div className="space-y-1.5 text-xs bg-[var(--bg-subtle)] p-3 border border-[var(--border-main)]">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Ngân hàng:</span>
                <strong className="text-[var(--text-heading)]">MB Bank</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Số tài khoản:</span>
                <strong className="text-[var(--text-heading)]">0397554865</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Chủ tài khoản:</span>
                <strong className="text-[var(--text-heading)]">Hataro</strong>
              </div>
              <div className="flex justify-between border-t border-[var(--border-main)] pt-1 font-bold">
                <span className="text-[var(--text-heading)]">Số tiền:</span>
                <span className="text-[var(--accent)]">{unitPrice.toLocaleString('vi-VN')} ₫</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="w-full py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Tôi đã chuyển khoản
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
