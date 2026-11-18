import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ToolItem } from '../../../types';
import { ToolCard } from './ToolCard';

interface ShowcaseGridProps {
  tools: ToolItem[];
  onSelectTool: (tool: ToolItem) => void;
}

export const ShowcaseGrid: React.FC<ShowcaseGridProps> = ({
  tools,
  onSelectTool,
}) => {
  const navigate = useNavigate();
  const featuredTools = tools.slice(0, 4);

  return (
    <main className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {featuredTools.map((tool) => (
          <ToolCard
            key={tool.id}
            tool={tool}
            onSelectTool={onSelectTool}
          />
        ))}
      </div>

      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={() => navigate('/tools')}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--border-main)] hover:border-[var(--accent)] text-xs text-[var(--text-main)] hover:text-[var(--accent)] font-mono transition-colors group cursor-pointer tracking-wider"
        >
          <span>Tất cả ({tools.length})</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
        </button>
      </div>
    </main>
  );
};
