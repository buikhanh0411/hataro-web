import React from 'react';
import type { ToolDetailItem } from '../../../types';
import { toTitleCase } from '../../../shared/utils/text';

interface ToolSummaryCardProps {
  product: ToolDetailItem;
  unitPrice: number;
}

export const ToolSummaryCard: React.FC<ToolSummaryCardProps> = ({
  product,
  unitPrice,
}) => {
  return (
    <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
        <span className="px-2 py-0.5 border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] font-semibold">
          {toTitleCase(product.tag)}
        </span>
        <span className={product.is_paid ? 'text-amber-400' : 'text-emerald-400'}>
          {product.is_paid ? `${unitPrice.toLocaleString('vi-VN')} ₫` : 'Miễn phí'}
        </span>
      </div>

      <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-heading)] tracking-tight">
        {product.name || product.title}
      </h1>

      <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
        {product.short_description || product.description}
      </p>
    </div>
  );
};
