import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ProjectItem } from '../../types';
import { ProjectCard } from './ProjectCard';

interface ShowcaseGridProps {
  projects: ProjectItem[];
  onSelectProject: (project: ProjectItem) => void;
  onViewMore: () => void;
}

export const ShowcaseGrid: React.FC<ShowcaseGridProps> = ({
  projects,
  onSelectProject,
  onViewMore,
}) => {
  // Chỉ hiển thị 4 sản phẩm nổi bật ở trang chủ
  const featuredProjects = projects.slice(0, 4);

  return (
    <main className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {featuredProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onSelectProject={onSelectProject}
          />
        ))}
      </div>

      {/* Nút Xem thêm chuyển sang trang kho dự án ngay trong web này */}
      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={onViewMore}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-xs text-[var(--text-main)] hover:text-[var(--accent)] font-mono transition-all group shadow-sm hover:shadow-[var(--card-shadow)] cursor-pointer"
        >
          <span>Xem thêm dự án ({projects.length})</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform text-[var(--accent)]" />
        </button>
      </div>
    </main>
  );
};
