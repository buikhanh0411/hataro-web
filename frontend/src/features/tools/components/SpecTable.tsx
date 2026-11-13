import React from 'react';
import type { ToolSpecItem } from '../../../types';

interface SpecTableProps {
  specs: ToolSpecItem[];
}

export const SpecTable: React.FC<SpecTableProps> = ({ specs }) => {
  if (!specs || specs.length === 0) {
    return (
      <div className="p-6 border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono">
        Chưa có thông số.
      </div>
    );
  }

  return (
    <div className="border border-[var(--border-main)] bg-[var(--bg-card)] overflow-hidden">
      <div className="divide-y divide-[var(--border-main)]">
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
