import React from 'react';
import { Clock, Sun, Moon } from 'lucide-react';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme }) => {
  return (
    <header className="flex justify-between items-center pb-3 border-b border-[var(--border-main)] transition-colors">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold tracking-widest text-[var(--text-heading)]">
          Bùi Khanh
        </span>
      </div>
      <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-emerald-500" />
          <span> Ở dưới chứ trên này có gì đâu </span>
        </span>
        <span className="text-[var(--border-main)]">|</span>
        <span>2026</span>
        <span className="text-[var(--border-main)]">|</span>

        {/* Nút chuyển đổi Light / Dark */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="p-1 rounded-md border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer flex items-center gap-1"
          title={theme === 'dark' ? 'Chuyển sang chế độ Sáng (Light)' : 'Chuyển sang chế độ Tối (Dark)'}
        >
          {theme === 'dark' ? (
            <Sun className="w-3 h-3 text-amber-400" />
          ) : (
            <Moon className="w-3 h-3 text-indigo-500" />
          )}
          <span className="text-[10px] font-mono uppercase font-medium">{theme}</span>
        </button>
      </div>
    </header>
  );
};
