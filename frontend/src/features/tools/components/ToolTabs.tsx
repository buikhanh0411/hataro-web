import React from 'react';
import type { ToolDetailItem } from '../../../types';
import { SpecTable } from './SpecTable';
import { ChangelogTimeline } from './ChangelogTimeline';
import { CommentSection } from './CommentSection';

export type TabMode = 'content' | 'specs' | 'changelogs' | 'comments';

interface ToolTabsProps {
  product: ToolDetailItem;
  activeTab: TabMode;
  onTabChange: (tab: TabMode) => void;
}

export const ToolTabs: React.FC<ToolTabsProps> = ({
  product,
  activeTab,
  onTabChange,
}) => {
  const tabs: { key: TabMode; label: string }[] = [
    { key: 'content', label: 'Chi tiết' },
    { key: 'specs', label: `Thông số (${product.specs?.length || 0})` },
    { key: 'changelogs', label: `Nhật ký (${product.changelogs?.length || 0})` },
    { key: 'comments', label: `Bình luận (${product.comments?.length || 0})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 border-b border-[var(--border-main)] overflow-x-auto no-scrollbar font-mono text-xs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={`px-3 py-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.key
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div>
        {activeTab === 'content' && (
          <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 sm:p-6 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
            <div className="whitespace-pre-line font-mono text-xs sm:text-[13px]">
              {product.detailed_content ||
                product.short_description ||
                'Chưa có tài liệu chi tiết.'}
            </div>
          </div>
        )}

        {activeTab === 'specs' && <SpecTable specs={product.specs || []} />}
        {activeTab === 'changelogs' && (
          <ChangelogTimeline changelogs={product.changelogs || []} />
        )}
        {activeTab === 'comments' && (
          <CommentSection
            slug={product.slug}
            comments={product.comments || []}
          />
        )}
      </div>
    </div>
  );
};
