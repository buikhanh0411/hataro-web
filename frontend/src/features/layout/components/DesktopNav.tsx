import React from 'react';
import { Home, FolderGit2, User as UserIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface NavItem {
  key: 'home' | 'tools' | 'about';
  icon: React.ComponentType<{ className?: string }>;
  hash: string;
  route?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'home', icon: Home, hash: '' },
  { key: 'tools', icon: FolderGit2, hash: '', route: '/tools' },
  { key: 'about', icon: UserIcon, hash: '', route: '/about' },
];

interface DesktopNavProps {
  items: NavItem[];
  isActive: (item: NavItem) => boolean;
  onNavClick: (item: NavItem) => void;
}

export const DesktopNav: React.FC<DesktopNavProps> = ({
  items,
  isActive,
  onNavClick,
}) => {
  const { t } = useTranslation();

  return (
    <nav className="hidden md:flex items-center gap-1">
      {items.map((item) => {
        const active = isActive(item);
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onNavClick(item)}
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
  );
};
