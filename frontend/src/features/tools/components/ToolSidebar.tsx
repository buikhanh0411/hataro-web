import React from 'react';
import type { ToolDetailItem } from '../../../types';
import { toTitleCase } from '../../../shared/utils/text';

interface ToolSidebarProps {
  product: ToolDetailItem;
  unitPrice: number;
  onCheckout: () => void;
}

export const ToolSidebar: React.FC<ToolSidebarProps> = ({
  product,
  unitPrice,
  onCheckout,
}) => {
  return (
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
              onClick={onCheckout}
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
  );
};
