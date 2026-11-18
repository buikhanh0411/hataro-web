import React from 'react';
import { ExternalLink, X } from 'lucide-react';

interface RedirectBannerProps {
  url: string;
  countdown: number;
  onCancel: () => void;
}

export const RedirectBanner: React.FC<RedirectBannerProps> = ({
  url,
  countdown,
  onCancel,
}) => {
  return (
    <div className="w-full p-3.5 border border-[var(--accent)]/50 bg-[var(--bg-main)] text-xs space-y-2 animate-fade-in font-mono shadow-sm">
      <div className="flex justify-between items-center text-[var(--text-heading)] font-bold">
        <span className="flex items-center gap-1.5 text-[var(--accent)]">
          <span className="w-2 h-2 bg-[var(--accent)] animate-ping" />
          Chuyển hướng sau {countdown}s
        </span>
        <button
          onClick={onCancel}
          type="button"
          className="p-1 hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-heading)] transition-colors cursor-pointer"
          title="Hủy chuyển hướng"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="text-[11px] text-[var(--text-main)] truncate flex items-center gap-1.5">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--accent)] underline hover:text-[var(--text-heading)] flex items-center gap-1 truncate font-medium"
        >
          {url}
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      </div>
    </div>
  );
};
