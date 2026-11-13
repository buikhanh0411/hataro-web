import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sun, Moon, Menu, X } from 'lucide-react';
import { DesktopNav, NAV_ITEMS, type NavItem } from './DesktopNav';
import { MobileMenu } from './MobileMenu';
import { UserMenu } from './UserMenu';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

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
    window.addEventListener('storage', handleHash);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handleHash);
      window.removeEventListener('storage', handleHash);
    };
  }, []);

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

        <DesktopNav
          items={NAV_ITEMS}
          isActive={isNavActive}
          onNavClick={handleNavClick}
        />

        <div className="flex items-center gap-1.5 text-xs">
          <UserMenu theme={theme} onToggleTheme={onToggleTheme} />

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
        <MobileMenu
          items={NAV_ITEMS}
          isActive={isNavActive}
          onNavClick={handleNavClick}
        />
      )}
    </header>
  );
};
