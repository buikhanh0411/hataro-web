import React from 'react';
import { ProductChangelogItem } from '../../types';
import { GitCommit, Calendar } from 'lucide-react';

interface ChangelogTimelineProps {
  changelogs: ProductChangelogItem[];
}

export const ChangelogTimeline: React.FC<ChangelogTimelineProps> = ({ changelogs }) => {
  if (!changelogs || changelogs.length === 0) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono flex flex-col items-center gap-2">
        <GitCommit className="w-4 h-4 text-[var(--text-muted)]" />
        <span>Chưa có nhật ký phiên bản (changelog).</span>
      </div>
    );
  }

  // Sắp xếp phiên bản mới nhất lên đầu
  const sortedChangelogs = [...changelogs].sort((a, b) => b.id - a.id);

  return (
    <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
        <span className="text-[11px] font-mono font-bold text-[var(--text-heading)] uppercase tracking-wider flex items-center gap-2">
          <GitCommit className="w-3.5 h-3.5 text-[var(--accent)]" />
          Nhật ký cập nhật (Changelog)
        </span>
        <span className="text-[10px] font-mono text-[var(--text-muted)]">
          {changelogs.length} phiên bản
        </span>
      </div>

      <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[var(--border-main)] font-mono">
        {sortedChangelogs.map((item) => (
          <div key={item.id || item.version} className="relative group">
            {/* Điểm dot trên timeline */}
            <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-[var(--bg-card)] border-2 border-[var(--accent)] group-hover:scale-125 transition-transform" />

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30">
                  {item.version}
                </span>
                {item.release_date && (
                  <span className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {item.release_date}
                  </span>
                )}
              </div>

              <div className="text-xs text-[var(--text-main)] leading-relaxed bg-[var(--bg-subtle)] p-3 rounded-lg border border-[var(--border-main)]/60 whitespace-pre-line">
                {item.notes}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
