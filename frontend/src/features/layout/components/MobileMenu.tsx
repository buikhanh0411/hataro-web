import React from 'react';
import { useTranslation } from 'react-i18next';
import type { NavItem } from './DesktopNav';

interface MobileMenuProps {
  items: NavItem[];
  isActive: (item: NavItem) => boolean;
  onNavClick: (item: NavItem) => void;
}

export const MobileMenu: React.FC<MobileMenuProps> = ({
  items,
  isActive,
  onNavClick,
}) => {
  const { t } = useTranslation();

  return (
    <div className="md:hidden mt-2 border border-[var(--border-main)] bg-[var(--bg-card)] p-1">
      {items.map((item) => {
        const active = isActive(item);
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onNavClick(item)}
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
  );
};
