import React from 'react';
import { LogItem as LogItemType } from '../../types';
import { LogItem } from './LogItem';

interface LogsListProps {
  logs: LogItemType[];
}

export const LogsList: React.FC<LogsListProps> = ({ logs }) => {
  return (
    <main className="space-y-2.5">
      {logs.map((log) => (
        <LogItem key={log.id} log={log} />
      ))}
    </main>
  );
};
