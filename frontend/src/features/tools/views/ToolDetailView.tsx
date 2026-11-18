import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ToolDetailItem } from '../../../types';
import { ApiError } from '../../../shared/api/client';
import { fetchTool } from '../api/toolsApi';
import { buildStaticToolFallback } from '../utils/staticToolFallback';
import { ToolHeroMedia } from '../components/ToolHeroMedia';
import { ToolSummaryCard } from '../components/ToolSummaryCard';
import { ToolTabs, type TabMode } from '../components/ToolTabs';
import { ToolSidebar } from '../components/ToolSidebar';
import { ToolCheckoutModal } from '../components/ToolCheckoutModal';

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
        const fallback = buildStaticToolFallback(slug);
        if (fallback) {
          setTool(fallback);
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
          <ToolHeroMedia product={product} />
          <ToolSummaryCard product={product} unitPrice={unitPrice} />
          <ToolTabs
            product={product}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        </div>

        <ToolSidebar
          product={product}
          unitPrice={unitPrice}
          onCheckout={() => setIsCheckoutOpen(true)}
        />
      </div>

      <ToolCheckoutModal
        open={isCheckoutOpen}
        product={product}
        unitPrice={unitPrice}
        onClose={() => setIsCheckoutOpen(false)}
      />
    </div>
  );
};
