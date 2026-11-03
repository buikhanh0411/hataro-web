import React from 'react';
import { LogItem as LogItemType } from '../../types';

interface LogItemProps {
  log: LogItemType;
}

export const LogItem: React.FC<LogItemProps> = ({ log }) => {
  return (
    <div className="flex justify-between items-center p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] text-xs transition-colors shadow-sm">
      <span className="text-[var(--text-main)] flex items-center gap-2">
        <span className="text-[var(--accent)] font-bold font-mono">{log.tag}</span>
        {log.title}
      </span>
      <span className="text-[var(--text-muted)] text-[10px] font-mono">{log.date}</span>
    </div>
  );
};
