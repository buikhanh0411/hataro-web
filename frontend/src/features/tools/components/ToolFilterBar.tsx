import React from 'react';
import { toTitleCase } from '../../../shared/utils/text';

interface ToolFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  tags: string[];
  selectedTag: string;
  onSelectTag: (tag: string) => void;
}

export const ToolFilterBar: React.FC<ToolFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  tags,
  selectedTag,
  onSelectTag,
}) => {
  return (
    <div className="space-y-3">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Tìm kiếm..."
        className="w-full px-3 py-2 border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors font-mono"
      />

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-mono no-scrollbar">
        {tags.map((tag) => {
          const isSelected = selectedTag === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(tag)}
              className={`px-2.5 py-1 border transition-colors cursor-pointer shrink-0 ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white font-semibold'
                  : 'border-[var(--border-main)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:border-[var(--accent)]'
              }`}
            >
              {toTitleCase(tag)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
