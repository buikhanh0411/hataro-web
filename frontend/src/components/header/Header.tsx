import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Menu,
  X,
  Search,
  Home,
  FolderGit2,
  FileText,
  User as UserIcon,
  LogIn,
  UserPlus,
  LogOut,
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
  { key: 'projects', label: 'Kho Sản phẩm & Dự án', icon: FolderGit2, hash: '#all-projects' },
  { key: 'logs', label: 'Nhật ký cập nhật', icon: FileText, hash: '#logs' },
  { key: 'about', label: 'Về tác giả', icon: UserIcon, hash: '#about' },
];

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  // Auth state from localStorage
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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate('/#all-projects');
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
    <header className="border-b border-[var(--border-main)] pb-3 space-y-2.5 transition-colors font-mono">
      {/* Top Utility Bar (Tiếng Việt, Theme, Search, Auth Buttons) */}
      <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-[var(--text-muted)]">
        {/* Left: Language & Theme */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[10px] text-[var(--text-main)]">
            <span>🇻🇳 Tiếng Việt</span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1 px-2 rounded-md border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] transition-all cursor-pointer flex items-center gap-1"
            title={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
          >
            {theme === 'dark' ? (
              <Sun className="w-3 h-3 text-amber-400" />
            ) : (
              <Moon className="w-3 h-3 text-indigo-500" />
            )}
            <span className="text-[10px] uppercase font-bold">{theme}</span>
          </button>
        </div>

        {/* Center: Search Bar with ⌘K Badge */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden sm:flex items-center relative flex-1 max-w-xs mx-3"
        >
          <Search className="w-3.5 h-3.5 absolute left-2.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm dự án, công nghệ..."
            className="w-full pl-8 pr-10 py-1 rounded-lg border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-card)] text-[11px] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors"
          />
          <span className="absolute right-2 px-1.5 py-0.2 rounded border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[9px] text-[var(--text-muted)]">
            ⌘K
          </span>
        </form>

        {/* Right: Auth Buttons */}
        <div className="flex items-center gap-1.5 text-xs">
          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--text-heading)] font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                {currentUser}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2 py-0.5 rounded border border-red-500/30 text-red-400 hover:bg-red-500/10 text-[10px] transition-colors cursor-pointer flex items-center gap-1"
              >
                <LogOut className="w-3 h-3" />
                <span>Thoát</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleNavClick('#all-projects')}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] text-[11px] transition-all cursor-pointer flex items-center gap-1"
              >
                <LogIn className="w-3 h-3" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('#all-projects')}
                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-[11px] transition-all cursor-pointer shadow-xs flex items-center gap-1"
              >
                <UserPlus className="w-3 h-3" />
                <span>Đăng ký</span>
              </button>
            </div>
          )}

          {/* Mobile hamburger button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-1 rounded-lg border border-[var(--border-main)] text-[var(--text-main)] hover:text-[var(--accent)] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Nav Bar (Logo & Primary Links) */}
      <div className="flex justify-between items-center pt-1 border-t border-[var(--border-main)]/60">
        <Link
          to="/"
          onClick={() => handleNavClick('')}
          className="flex items-center gap-2 group cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-red-600 to-amber-600 flex items-center justify-center text-white font-bold text-xs shadow-xs">
            H
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-wider text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors uppercase">
                HATARO STORE
              </span>
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[9px] font-semibold">
                PRO
              </span>
            </div>
            <p className="text-[10px] text-[var(--text-muted)] -mt-0.5">
              Hệ sinh thái Dự án & Sản phẩm công nghệ
            </p>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-1.5 text-xs">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-card)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-2 space-y-1 text-xs animate-page-slide-in-right shadow-xl">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.hash)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors cursor-pointer text-left ${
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
