import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  User as UserIcon,
  LogOut,
  LogIn,
  ChevronDown,
  Settings,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth';
import { ProviderLogo } from './ProviderLogo';

interface UserMenuProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const UserMenu: React.FC<UserMenuProps> = ({ theme, onToggleTheme }) => {
  const navigate = useNavigate();
  const { username: currentUser, provider, profile, logout } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation();

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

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

  if (!currentUser) {
    return (
      <button
        type="button"
        onClick={() => navigate('/login')}
        className="p-1.5 text-[var(--text-main)] hover:text-[var(--accent)] transition-colors cursor-pointer"
        title="Đăng nhập"
      >
        <LogIn className="w-4 h-4" />
      </button>
    );
  }

  return (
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
              logout();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--text-main)] hover:bg-[var(--bg-subtle)] hover:text-red-400 border-t border-[var(--border-main)] cursor-pointer transition-colors"
          >
            <LogOut className="w-3 h-3" />
            {t('logout')}
          </button>
        </div>
      )}
    </div>
  );
};
