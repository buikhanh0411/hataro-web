import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Menu,
  X,
  Home,
  FolderGit2,
  User as UserIcon,
  LogOut,
  LogIn,
  ChevronDown,
  Settings,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { ProviderLogo } from './ProviderLogo';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

interface NavItem {
  key: 'home' | 'tools' | 'about';
  icon: React.ComponentType<{ className?: string }>;
  hash: string;
  route?: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'home', icon: Home, hash: '' },
  { key: 'tools', icon: FolderGit2, hash: '', route: '/tools' },
  { key: 'about', icon: UserIcon, hash: '', route: '/about' },
];

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Auth state
  const { username: currentUser, provider, profile, logout } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation();

  const [activeHash, setActiveHash] = useState(() => {
    return typeof window !== 'undefined' ? window.location.hash : '';
  });

  useEffect(() => {
    const handleHash = () => {
      setActiveHash(window.location.hash);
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

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

  const handleNavClick = (item: NavItem) => {
    setMobileMenuOpen(false);
    if (item.route) {
      navigate(item.route);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (location.pathname !== '/') {
      navigate('/' + item.hash);
    } else {
      if (item.hash) {
        window.location.hash = item.hash;
      } else {
        window.history.pushState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleLogout = () => {
    logout();
  };

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [userMenuOpen]);

  const isNavActive = (item: NavItem) => {
    if (item.route) {
      return location.pathname === item.route;
    }
    if (location.pathname !== '/') return false;
    if (item.hash === '') {
      return activeHash === '' || activeHash === '#' || activeHash === '#home';
    }
    return activeHash === item.hash;
  };

  return (
    <header className="border-b border-[var(--border-main)] pb-2.5 font-mono text-xs transition-colors">
      <div className="flex justify-between items-center gap-2">
        <Link
          to="/"
          onClick={() => handleNavClick(NAV_ITEMS[0])}
          className="flex items-center gap-2 group cursor-pointer shrink-0"
        >
          <span className="w-2 h-2 bg-[var(--accent)]" />
          <span className="text-xs font-bold tracking-wider text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors">
            Hataro
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`px-3 py-1 transition-colors cursor-pointer text-xs tracking-wide ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                }`}
              >
                {t(item.key)}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 text-xs">
          {currentUser ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent)] text-[11px] cursor-pointer transition-colors"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
              >
                {profile?.avatar_url && !avatarFailed ? (
                  <img
                    src={profile.avatar_url}
                    alt={currentUser}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-4 h-4 object-cover border border-[var(--border-main)]"
                  />
                ) : (
                  <ProviderLogo provider={provider} />
                )}
                <span className="text-[var(--text-heading)] font-semibold truncate max-w-[80px]">
                  {profile?.display_name || currentUser}
                </span>
                <ChevronDown
                  className={`w-3 h-3 text-[var(--text-muted)] transition-transform ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1 z-50 w-48 border border-[var(--border-main)] bg-[var(--bg-card)] shadow-lg font-mono text-[11px]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/user-profile');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--text-main)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-heading)] cursor-pointer transition-colors"
                  >
                    <UserIcon className="w-3 h-3" />
                    {t('profile')}
                  </button>

                  <div className="border-t border-[var(--border-main)] px-3 py-2 space-y-2">
                    <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                      <Settings className="w-3 h-3" />
                      {t('settings')}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">{t('theme')}</span>
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        className="flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {theme === 'dark' ? (
                          <Moon className="w-3 h-3" />
                        ) : (
                          <Sun className="w-3 h-3" />
                        )}
                        {theme === 'dark' ? t('dark') : t('light')}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">{t('language')}</span>
                      <div className="flex border border-[var(--border-main)]">
                        {(['vi', 'en'] as const).map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => i18n.changeLanguage(code)}
                            className={`px-1.5 py-0.5 cursor-pointer transition-colors ${
                              i18n.language === code
                                ? 'bg-[var(--accent)] text-white font-semibold'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                            }`}
                          >
                            {code.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--text-main)] hover:bg-[var(--bg-subtle)] hover:text-red-400 border-t border-[var(--border-main)] cursor-pointer transition-colors"
                  >
                    <LogOut className="w-3 h-3" />
                    {t('logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="p-1.5 text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              title="Đăng nhập"
            >
              <LogIn className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-1.5 text-[var(--text-main)] hover:text-[var(--accent)] cursor-pointer"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden mt-2 border border-[var(--border-main)] bg-[var(--bg-card)] p-1">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`w-full flex items-center gap-2 px-3 py-2 transition-colors cursor-pointer text-left text-xs ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(item.key)}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
