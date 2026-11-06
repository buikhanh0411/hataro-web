import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sun, Moon, Menu, X, Home, FolderGit2, FileText, User as UserIcon } from 'lucide-react';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

interface NavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  hash: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'Trang chủ', icon: Home, hash: '' },
  { key: 'projects', label: 'Dự án', icon: FolderGit2, hash: '#all-projects' },
  { key: 'logs', label: 'Nhật ký', icon: FileText, hash: '#logs' },
  { key: 'about', label: 'Giới thiệu', icon: UserIcon, hash: '#about' },
];

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const [activeHash, setActiveHash] = useState(() => {
    return typeof window !== 'undefined' ? window.location.hash : '';
  });

  useEffect(() => {
    const handleHash = () => {
      setActiveHash(window.location.hash);
    };
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handleHash);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handleHash);
    };
  }, []);

  const handleNavClick = (hash: string) => {
    setMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/' + hash);
    } else {
      if (hash) {
        window.location.hash = hash;
      } else {
        window.history.pushState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const isNavActive = (item: NavItem) => {
    if (location.pathname !== '/') return false;
    if (item.hash === '') {
      return activeHash === '' || activeHash === '#' || activeHash === '#home';
    }
    return activeHash === item.hash;
  };

  return (
    <header className="border-b border-[var(--border-main)] pb-3 space-y-3 transition-colors">
      <div className="flex justify-between items-center">
        {/* Brand Logo / Tên tác giả */}
        <Link
          to="/"
          onClick={() => handleNavClick('')}
          className="flex items-center gap-2 group cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold tracking-widest text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors font-mono uppercase">
            Bùi Khanh
          </span>
          <span className="text-[10px] font-mono text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-colors hidden sm:inline">
            // 01
          </span>
        </Link>

        {/* Desktop Menu Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 bg-[var(--bg-card)] px-2 py-1 rounded-xl border border-[var(--border-main)] font-mono text-xs">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Year Badge + Theme Toggle + Mobile Toggle */}
        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono">
          <span className="hidden sm:inline px-2 py-0.5 rounded border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[10px]">
            2026
          </span>

          {/* Nút chuyển đổi Light / Dark */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
            title={theme === 'dark' ? 'Chuyển sang chế độ Sáng (Light)' : 'Chuyển sang chế độ Tối (Dark)'}
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-500" />
            )}
            <span className="text-[10px] font-mono uppercase font-semibold hidden sm:inline">
              {theme}
            </span>
          </button>

          {/* Nút Hamburger bật/tắt Mobile Menu */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-1.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown Panel */}
      {mobileMenuOpen && (
        <div className="md:hidden rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-2 space-y-1 font-mono text-xs animate-page-slide-in-right shadow-lg">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
