import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ProjectItem } from '../../types';

interface ProjectCardProps {
  project: ProjectItem;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project }) => {
  const statusColor =
    project.statusType === 'success'
      ? 'text-emerald-400'
      : project.statusType === 'warning'
      ? 'text-yellow-400'
      : 'text-zinc-400';

  const statusDot =
    project.statusType === 'success'
      ? '●'
      : project.statusType === 'warning'
      ? '◌'
      : '';

  return (
    <a
      href={project.url}
      target={project.url.startsWith('http') ? '_blank' : undefined}
      rel={project.url.startsWith('http') ? 'noopener noreferrer' : undefined}
      className="p-4 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-950/70 hover:bg-zinc-900/50 transition-all flex flex-col justify-between group"
    >
      <div>
        <div className="flex justify-between items-start mb-2">
          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded border border-white/10 text-zinc-400">
            {project.tag}
          </span>
          <span className={`text-[9px] ${statusColor}`}>
            {statusDot ? `${statusDot} ` : ''}
            {project.status}
          </span>
        </div>
        <h4 className="text-sm font-bold text-white group-hover:text-red-500 transition-colors flex items-center gap-1.5">
          {project.name}
          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </h4>
        <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
          {project.description}
        </p>
      </div>
      <div className="mt-4 pt-2.5 border-t border-zinc-800/60 flex justify-between items-center text-[10px] text-zinc-400">
        <span>{project.tech}</span>
        <span className="group-hover:translate-x-0.5 transition-transform text-zinc-300 group-hover:text-white">
          {project.linkText}
        </span>
      </div>
    </a>
  );
};
