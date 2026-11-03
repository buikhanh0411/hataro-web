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
      className="p-4 rounded-xl border border-[#3a4a5b] hover:border-[#39a0ed]/60 bg-[#161f27]/85 hover:bg-[#1a2530] transition-all flex flex-col justify-between group shadow-sm hover:shadow-md"
    >
      <div>
        <div className="flex justify-between items-start mb-2">
          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded border border-[#3a4a5b] text-[#dbdbdb] bg-[#202b38]/50">
            {project.tag}
          </span>
          <span className={`text-[9px] ${statusColor}`}>
            {statusDot ? `${statusDot} ` : ''}
            {project.status}
          </span>
        </div>
        <h4 className="text-sm font-bold text-white group-hover:text-[#39a0ed] transition-colors flex items-center gap-1.5">
          {project.name}
          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </h4>
        <p className="text-xs text-[#dbdbdb]/85 mt-1 leading-relaxed">
          {project.description}
        </p>
      </div>
      <div className="mt-4 pt-2.5 border-t border-[#3a4a5b]/60 flex justify-between items-center text-[10px] text-[#dbdbdb]/70">
        <span>{project.tech}</span>
        <span className="group-hover:translate-x-0.5 transition-transform text-[#39a0ed] group-hover:underline">
          {project.linkText}
        </span>
      </div>
    </a>
  );
};
