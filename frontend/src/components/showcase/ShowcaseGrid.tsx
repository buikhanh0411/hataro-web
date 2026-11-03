import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ProjectItem } from '../../types';
import { ProjectCard } from './ProjectCard';

interface ShowcaseGridProps {
  projects: ProjectItem[];
  onSelectProject: (project: ProjectItem) => void;
}

export const ShowcaseGrid: React.FC<ShowcaseGridProps> = ({ projects, onSelectProject }) => {
  return (
    <main className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onSelectProject={onSelectProject}
          />
        ))}
      </div>

      {/* Nút Xem thêm chuyển sang link GitHub Repositories */}
      <div className="pt-2 flex justify-center">
        <a
          href="https://github.com/buikhanh0411?tab=repositories"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-xs text-[var(--text-main)] hover:text-[var(--accent)] font-mono transition-all group shadow-sm hover:shadow-[var(--card-shadow)] cursor-pointer"
        >
          <span>Xem thêm dự án trên GitHub</span>
          <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform text-[var(--accent)]" />
        </a>
      </div>
    </main>
  );
};
