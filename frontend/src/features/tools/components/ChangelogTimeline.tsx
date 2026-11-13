import React from 'react';
import type { ToolChangelogItem } from '../../../types';

interface ChangelogTimelineProps {
  changelogs: ToolChangelogItem[];
}

export const ChangelogTimeline: React.FC<ChangelogTimelineProps> = ({ changelogs }) => {
  if (!changelogs || changelogs.length === 0) {
    return (
      <div className="p-6 border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono">
        Chưa có nhật ký.
      </div>
    );
  }

  const sortedChangelogs = [...changelogs].sort((a, b) => b.id - a.id);

  return (
    <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
      <div className="divide-y divide-[var(--border-main)] font-mono">
        {sortedChangelogs.map((item) => (
          <div key={item.id || item.version} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="font-bold text-[var(--accent)]">
                {item.version}
              </span>
              {item.release_date && (
                <span className="text-[var(--text-muted)]">{item.release_date}</span>
              )}
            </div>
            <div className="text-xs text-[var(--text-main)] leading-relaxed whitespace-pre-line">
              {item.notes}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
