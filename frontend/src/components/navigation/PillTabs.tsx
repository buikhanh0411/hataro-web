import React from 'react';
import { LayoutGrid, FileText, User } from 'lucide-react';
import { TabKey } from '../../types';

interface PillTabsProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
}

export const PillTabs: React.FC<PillTabsProps> = ({ activeTab, onTabChange }) => {
  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: 'showcase',
      label: 'SHOWCASE',
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      key: 'logs',
      label: 'LOGS',
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      key: 'about',
      label: 'ABOUT',
      icon: <User className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <nav className="flex items-center border border-[var(--border-main)] rounded-full p-1 bg-[var(--bg-card)] backdrop-blur text-xs transition-colors shadow-sm">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={`flex-1 py-1.5 px-3 rounded-full text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer font-medium ${
              isActive
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
