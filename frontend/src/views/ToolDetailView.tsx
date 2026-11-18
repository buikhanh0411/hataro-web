import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ToolDetailItem } from '../types';
import { ImageGallery } from '../components/tools/ImageGallery';
import { SpecTable } from '../components/tools/SpecTable';
import { ChangelogTimeline } from '../components/tools/ChangelogTimeline';
import { CommentSection } from '../components/tools/CommentSection';
import { CheckoutModal } from '../components/tools/detail/CheckoutModal';
import { PurchaseCard } from '../components/tools/detail/PurchaseCard';
import { ToolBreadcrumbs } from '../components/tools/detail/ToolBreadcrumbs';
import { ToolHeroImage } from '../components/tools/detail/ToolHeroImage';
import { Spinner } from '../components/ui/Spinner';
import { Tabs } from '../components/ui/Tabs';
import { fetchTool } from '../api/tools';
import { ApiError } from '../api/client';
import { TOOLS as DEFAULT_TOOLS } from '../data/tools';
import { toTitleCase } from '../utils/text';
import { formatVnd } from '../utils/format';
import { toolItemToDetail } from '../utils/toolFallback';
import { usePageMeta } from '../hooks/usePageMeta';

type TabMode = 'content' | 'specs' | 'changelogs' | 'comments';

export const ToolDetailView: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [product, setTool] = useState<ToolDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabMode>('content');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  usePageMeta(
    product
      ? {
          title: product.name || toTitleCase(product.slug || 'Công cụ'),
          description: product.short_description || 'Chi tiết công cụ & dự án của Hataro.',
          path: `/tools/${product.slug}`,
          type: 'product',
          keywords: ['hataro', product.name, product.tag, 'tool'],
        }
      : { title: 'Công cụ', path: slug ? `/tools/${slug}` : '/tools' },
  );

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchTool(slug)
      .then((data) => {
        if (!cancelled) setTool(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const staticMatch = DEFAULT_TOOLS.find((p) => String(p.id) === slug || p.slug === slug);
        if (staticMatch) {
          setTool(toolItemToDetail(staticMatch));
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
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <Spinner />;

  if (error || !product) {
    return (
      <div className="p-8 border border-[var(--border-main)] bg-[var(--bg-card)] text-center space-y-4 font-mono max-w-xl mx-auto my-12">
        <div className="text-sm font-bold text-[var(--text-heading)]">404</div>
        <p className="text-xs text-[var(--text-muted)]">{error || 'Sản phẩm không tồn tại.'}</p>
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
  const name = product.name || product.title || '';

  return (
    <div className="space-y-5 animate-page-slide-in-right">
      <ToolBreadcrumbs name={name} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
            <ToolHeroImage product={product} />
            {product.images && product.images.length > 1 && (
              <ImageGallery images={product.images} title={name} />
            )}
          </div>

          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="px-2 py-0.5 border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] font-semibold">
                {toTitleCase(product.tag)}
              </span>
              <span className={product.is_paid ? 'text-amber-400' : 'text-emerald-400'}>
                {product.is_paid ? formatVnd(unitPrice) : 'Miễn phí'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-heading)] tracking-tight">
              {name}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
              {product.short_description || product.description}
            </p>
          </div>

          <div className="space-y-4">
            <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
            <div>
              {activeTab === 'content' && (
                <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
                  <div className="whitespace-pre-line font-mono text-xs sm:text-[13px]">
                    {product.detailed_content ||
                      product.short_description ||
                      'Chưa có tài liệu chi tiết.'}
                  </div>
                </div>
              )}
              {activeTab === 'specs' && <SpecTable specs={product.specs || []} />}
              {activeTab === 'changelogs' && (
                <ChangelogTimeline changelogs={product.changelogs || []} />
              )}
              {activeTab === 'comments' && (
                <CommentSection slug={product.slug} comments={product.comments || []} />
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4">
          <PurchaseCard
            product={product}
            unitPrice={unitPrice}
            onCheckout={() => setIsCheckoutOpen(true)}
          />
        </div>
      </div>

      <CheckoutModal
        open={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        product={product}
        unitPrice={unitPrice}
      />
    </div>
  );
};
