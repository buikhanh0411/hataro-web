import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ToolItem } from '../types';
import { toTitleCase } from '../utils/text';
import { fetchToolTags, fetchTools } from '../api/tools';
import { ToolCard } from '../components/showcase/ToolCard';

interface AllToolsViewProps {
  onSelectTool: (tool: ToolItem) => void;
}

const PAGE_SIZE = 8;

export const AllToolsView: React.FC<AllToolsViewProps> = ({ onSelectTool }) => {
  const navigate = useNavigate();
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [tags, setTags] = useState<string[]>(['ALL']);
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchToolTags()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) setTags(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      let cancelled = false;

      setLoading(true);
      fetchTools({ page, tag: selectedTag, search: searchQuery })
        .then((data) => {
          if (cancelled) return;
          setTools(data.results || []);
          setCount(data.count || 0);
        })
        .catch(() => {
          if (!cancelled) {
            setTools([]);
            setCount(0);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }, 300);

    return () => clearTimeout(timer);
  }, [page, selectedTag, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const changeTag = (tag: string) => {
    setSelectedTag(tag);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[var(--border-main)]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 px-3 py-1.5 border border-[var(--border-main)] hover:border-[var(--accent)] text-xs text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer font-mono group"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
          <span>Quay lại</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)] tracking-wider">
          <span className="text-[var(--text-heading)] font-bold">Kho công cụ</span>
          <span>{count}</span>
        </div>
      </div>

      <div className="space-y-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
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
                onClick={() => changeTag(tag)}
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

      {loading ? (
        <div className="p-8 text-center border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-muted)] font-mono">
          Đang tải...
        </div>
      ) : tools.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {tools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onSelectTool={onSelectTool} />
          ))}
        </div>
      ) : (
        <div className="p-8 text-center border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-muted)] font-mono">
          Không có kết quả.
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 font-mono text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="p-1.5 border border-[var(--border-main)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            aria-label="Trang trước"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[var(--text-muted)]">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="p-1.5 border border-[var(--border-main)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            aria-label="Trang sau"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
