import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProjectItem } from '../../types';

interface ProjectCardProps {
  project: ProjectItem;
  onSelectProject?: (project: ProjectItem) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onSelectProject }) => {
  const navigate = useNavigate();

  const statusColor =
    project.statusType === 'success'
      ? 'text-emerald-500'
      : project.statusType === 'warning'
      ? 'text-amber-500'
      : 'text-[var(--text-muted)]';

  const statusDot =
    project.statusType === 'success'
      ? '●'
      : project.statusType === 'warning'
      ? '◌'
      : '';

  const handleClick = () => {
    if (project.slug || project.id) {
      navigate(`/products/${project.slug || project.id}`);
    } else if (onSelectProject) {
      onSelectProject(project);
    }
  };

  const formattedPrice =
    project.is_paid && project.price
      ? `${Number(project.price).toLocaleString('vi-VN')} ₫`
      : 'FREE';

  return (
    <div
      onClick={handleClick}
      className="p-4 rounded-xl border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] transition-all flex flex-col justify-between group shadow-sm hover:shadow-[var(--card-shadow)] cursor-pointer select-none"
    >
      <div>
        <div className="flex justify-between items-start mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] uppercase px-1.5 py-0.5 rounded border border-[var(--border-main)] text-[var(--text-muted)] bg-[var(--bg-subtle)] font-mono font-medium">
              {project.tag}
            </span>
            <span
              className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-semibold ${
                project.is_paid
                  ? 'border border-amber-500/40 bg-amber-500/10 text-amber-400'
                  : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
              }`}
            >
              {formattedPrice}
            </span>
          </div>
          <span className={`text-[9px] font-mono ${statusColor}`}>
            {statusDot ? `${statusDot} ` : ''}
            {project.status}
          </span>
        </div>
        <h4 className="text-sm font-bold text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors flex items-center gap-1.5">
          {project.name}
          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </h4>
        <p className="text-xs text-[var(--text-main)] mt-1.5 leading-relaxed line-clamp-2">
          {project.short_description || project.description}
        </p>
      </div>
      <div className="mt-4 pt-2.5 border-t border-[var(--border-main)]/60 flex justify-between items-center text-[10px] text-[var(--text-muted)] font-mono">
        <span>{project.tech || (project.tag && `Stack: ${project.tag}`)}</span>
        <span className="group-hover:translate-x-0.5 transition-transform text-[var(--accent)] font-medium group-hover:underline">
          Chi tiết ↗
        </span>
      </div>
    </div>
  );
};
