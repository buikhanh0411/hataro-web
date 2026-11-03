import React from 'react';
import { LogItem as LogItemType } from '../../types';

interface LogItemProps {
  log: LogItemType;
}

export const LogItem: React.FC<LogItemProps> = ({ log }) => {
  return (
    <div className="flex justify-between items-center p-3.5 rounded-xl border border-zinc-800 bg-zinc-950/60 text-xs">
      <span className="text-zinc-300 flex items-center gap-2">
        <span className="text-red-500 font-bold">{log.tag}</span>
        {log.title}
      </span>
      <span className="text-zinc-400 text-[10px]">{log.date}</span>
    </div>
  );
};
