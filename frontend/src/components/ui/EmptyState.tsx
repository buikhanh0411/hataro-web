import React from 'react';

interface EmptyStateProps {
  children: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ children }) => (
  <div className="p-6 border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono">
    {children}
  </div>
);
