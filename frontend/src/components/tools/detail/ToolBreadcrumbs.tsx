import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface ToolBreadcrumbsProps {
  name: string;
}

export const ToolBreadcrumbs: React.FC<ToolBreadcrumbsProps> = ({ name }) => (
  <div className="flex justify-between items-center gap-3 pb-3 border-b border-[var(--border-main)] font-mono text-xs text-[var(--text-muted)]">
    <div className="flex items-center gap-1.5 text-[11px] min-w-0">
      <Link to="/tools" className="hover:text-[var(--accent)] transition-colors shrink-0">
        Công cụ
      </Link>
      <span>/</span>
      <span className="text-[var(--text-heading)] font-semibold truncate">{name}</span>
    </div>

    <Link
      to="/"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[var(--border-main)] hover:border-[var(--accent)] text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer text-[11px] shrink-0"
    >
      <ArrowLeft className="w-3 h-3" />
      <span>Quay lại</span>
    </Link>
  </div>
);
