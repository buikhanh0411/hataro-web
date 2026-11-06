import React, { useState, useMemo } from 'react';
import { ArrowLeft, Search, Filter } from 'lucide-react';
import { ProjectItem } from '../../types';
import { ProjectCard } from './ProjectCard';

interface AllProjectsViewProps {
  projects: ProjectItem[];
  onBack: () => void;
  onSelectProject: (project: ProjectItem) => void;
}

export const AllProjectsView: React.FC<AllProjectsViewProps> = ({
  projects,
  onBack,
  onSelectProject,
}) => {
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Lấy danh sách tag duy nhất từ các dự án
  const tags = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.tag) set.add(p.tag);
    });
    return ['ALL', ...Array.from(set)];
  }, [projects]);

  // Lọc theo tag và tìm kiếm
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchTag = selectedTag === 'ALL' || p.tag === selectedTag;
      const matchSearch =
        searchQuery.trim() === '' ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.description || p.short_description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.tech || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchTag && matchSearch;
    });
  }, [projects, selectedTag, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Thanh điều hướng quay lại trang chủ */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[var(--border-main)]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-xs text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer font-mono group"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
          <span>Quay lại trang chủ</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
          <span className="text-[var(--text-heading)] font-bold">KHO DỰ ÁN</span>
          <span>•</span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-main)] text-[10px]">
            {filteredProjects.length} / {projects.length} sản phẩm
          </span>
        </div>
      </div>

      {/* Thanh tìm kiếm và bộ lọc Tags */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm dự án, công nghệ, tính năng..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors font-mono"
          />
        </div>

        {/* Danh sách Tags */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-mono no-scrollbar">
          <Filter className="w-3 h-3 text-[var(--text-muted)] shrink-0 mr-1" />
          {tags.map((tag) => {
            const isSelected = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`px-2.5 py-1 rounded-lg border transition-all cursor-pointer shrink-0 uppercase ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white font-semibold shadow-sm'
                    : 'border-[var(--border-main)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:border-[var(--accent)]'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lưới tất cả sản phẩm */}
      {filteredProjects.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onSelectProject={onSelectProject}
            />
          ))}
        </div>
      ) : (
        <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-muted)] font-mono">
          Không tìm thấy dự án nào khớp với từ khoá "{searchQuery}".
        </div>
      )}
    </div>
  );
};
