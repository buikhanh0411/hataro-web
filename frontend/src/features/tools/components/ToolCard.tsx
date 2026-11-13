import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ToolItem } from '../../../types';
import { toTitleCase } from '../../../shared/utils/text';

interface ToolCardProps {
  tool: ToolItem;
  onSelectTool?: (tool: ToolItem) => void;
}

export const ToolCard: React.FC<ToolCardProps> = ({ tool, onSelectTool }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    if (tool.slug || tool.id) {
      navigate(`/tools/${tool.slug || tool.id}`);
    } else if (onSelectTool) {
      onSelectTool(tool);
    }
  };

  const formattedPrice =
    tool.is_paid && tool.price
      ? `${Number(tool.price).toLocaleString('vi-VN')} ₫`
      : 'Free';

  return (
    <div
      onClick={handleClick}
      className="p-4 border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] transition-colors flex flex-col justify-between group cursor-pointer select-none"
    >
      <div>
        <div className="flex justify-between items-center mb-2 font-mono text-[10px]">
          <span className="text-[var(--text-muted)]">{toTitleCase(tool.tag)}</span>
          <span className={tool.is_paid ? 'text-amber-400' : 'text-emerald-400'}>
            {formattedPrice}
          </span>
        </div>
        <h4 className="text-sm font-bold text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors flex items-center gap-1.5">
          {tool.name}
          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </h4>
        <p className="text-xs text-[var(--text-main)] mt-1.5 leading-relaxed line-clamp-2">
          {tool.short_description || tool.description}
        </p>
      </div>
    </div>
  );
};
