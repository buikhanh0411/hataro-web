import React from 'react';
import { ProductSpecItem } from '../../types';
import { Cpu } from 'lucide-react';

interface SpecTableProps {
  specs: ProductSpecItem[];
}

export const SpecTable: React.FC<SpecTableProps> = ({ specs }) => {
  if (!specs || specs.length === 0) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono flex flex-col items-center gap-2">
        <Cpu className="w-4 h-4 text-[var(--text-muted)]" />
        <span>Chưa có thông số kỹ thuật cho sản phẩm này.</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] overflow-hidden shadow-sm">
      <div className="px-4 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-subtle)] flex items-center justify-between">
        <span className="text-[11px] font-mono font-bold text-[var(--text-heading)] uppercase tracking-wider flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" />
          Thông số kỹ thuật (Specifications)
        </span>
        <span className="text-[10px] font-mono text-[var(--text-muted)]">
          {specs.length} mục
        </span>
      </div>

      <div className="divide-y divide-[var(--border-main)]/60">
        {specs.map((spec) => (
          <div
            key={spec.id || spec.spec_key}
            className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors text-xs font-mono gap-1.5"
          >
            <span className="text-[var(--text-muted)] font-medium sm:w-1/3">
              {spec.spec_key}
            </span>
            <span className="text-[var(--text-heading)] font-semibold sm:w-2/3 break-words">
              {spec.spec_value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
