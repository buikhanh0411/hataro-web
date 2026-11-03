import React from 'react';
import { ProjectItem } from '../../types';
import { ProjectCard } from './ProjectCard';

interface ShowcaseGridProps {
  projects: ProjectItem[];
  onSelectProject: (project: ProjectItem) => void;
}

export const ShowcaseGrid: React.FC<ShowcaseGridProps> = ({ projects, onSelectProject }) => {
  return (
    <main className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onSelectProject={onSelectProject}
          />
        ))}
      </div>
    </main>
  );
};
