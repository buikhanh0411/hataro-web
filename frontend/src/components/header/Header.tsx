import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Menu,
  X,
  Home,
  FolderGit2,
  FileText,
  User as UserIcon,
  LogOut,
  LogIn,
} from 'lucide-react';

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
  { key: 'about', label: 'Về tôi', icon: UserIcon, hash: '#about' },
];

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Auth state
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('hataro_user') : null;
  });

  const [activeHash, setActiveHash] = useState(() => {
    return typeof window !== 'undefined' ? window.location.hash : '';
  });

  useEffect(() => {
    const handleHash = () => {
      setActiveHash(window.location.hash);
      setCurrentUser(localStorage.getItem('hataro_user'));
    };
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handleHash);
    window.addEventListener('storage', handleHash);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handleHash);
      window.removeEventListener('storage', handleHash);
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

  const handleLogout = () => {
    localStorage.removeItem('hataro_token');
    localStorage.removeItem('hataro_user');
    setCurrentUser(null);
  };

  const isNavActive = (item: NavItem) => {
    if (location.pathname !== '/') return false;
    if (item.hash === '') {
      return activeHash === '' || activeHash === '#' || activeHash === '#home';
    }
    return activeHash === item.hash;
  };

  return (
    <header className="border-b border-[var(--border-main)] pb-2.5 font-mono text-xs transition-colors">
      {/* Single Compact Slim Row */}
      <div className="flex justify-between items-center gap-2">
        {/* Left: Brand Logo */}
        <Link
          to="/"
          onClick={() => handleNavClick('')}
          className="flex items-center gap-2 group cursor-pointer shrink-0"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold tracking-wider text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors uppercase">
            Bùi Khanh
          </span>
          <span className="text-[10px] text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-colors hidden sm:inline">
            // 01
          </span>
        </Link>

        {/* Center: Compact Nav Items */}
        <nav className="hidden md:flex items-center gap-1 bg-[var(--bg-card)] px-1.5 py-1 rounded-xl border border-[var(--border-main)] shadow-2xs">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer text-xs ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card-hover)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Theme Toggle & Auth Badge */}
        <div className="flex items-center gap-1.5 text-xs">
          {currentUser ? (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)] text-[11px]">
              <span className="text-[var(--text-heading)] font-semibold truncate max-w-[80px]">
                {currentUser}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-red-400 hover:text-red-300 p-0.5 cursor-pointer ml-1"
                title="Đăng xuất"
              >
                <LogOut className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('#all-projects')}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] text-[11px] transition-all cursor-pointer"
            >
              <LogIn className="w-3 h-3" />
              <span>Đăng nhập</span>
            </button>
          )}

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
            title={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-500" />
            )}
            <span className="text-[10px] font-semibold uppercase hidden sm:inline">
              {theme}
            </span>
          </button>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-1.5 rounded-lg border border-[var(--border-main)] text-[var(--text-main)] hover:text-[var(--accent)] cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden mt-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-2 space-y-1 animate-page-slide-in-right shadow-xl">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors cursor-pointer text-left text-xs ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
