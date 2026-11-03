import React from 'react';
import { LogItem as LogItemType } from '../../types';

interface LogItemProps {
  log: LogItemType;
}

export const LogItem: React.FC<LogItemProps> = ({ log }) => {
  return (
    <div className="flex justify-between items-center p-3.5 rounded-xl border border-[#3a4a5b] bg-[#161f27]/80 text-xs">
      <span className="text-[#dbdbdb] flex items-center gap-2">
        <span className="text-[#39a0ed] font-bold">{log.tag}</span>
        {log.title}
      </span>
      <span className="text-[#dbdbdb]/60 text-[10px]">{log.date}</span>
    </div>
  );
};
