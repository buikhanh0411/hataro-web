import React from 'react';
import { SOCIAL_CONTACTS } from '../../data/social';
import { SocialIcon } from '../ui/SocialIcon';

export const Footer: React.FC = () => {
  return (
    <footer className="pt-6 border-t border-[var(--border-main)] flex flex-col sm:flex-row justify-between items-center gap-3 text-[11px] text-[var(--text-muted)] transition-colors">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[var(--text-main)] font-medium">© 2026 Hataro</span>
      </div>

      <div className="flex items-center gap-4 font-mono">
        {SOCIAL_CONTACTS.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target={item.url.startsWith('http') ? '_blank' : undefined}
            rel={item.url.startsWith('http') ? 'noopener noreferrer' : undefined}
            className="text-[var(--text-muted)] hover:text-[var(--text-heading)] transition-colors flex items-center gap-1"
          >
            <SocialIcon
              iconName={item.iconName}
              className={`w-3.5 h-3.5 ${item.iconName === 'facebook' ? 'text-[var(--accent)]' : item.iconName === 'mail' ? 'text-red-500' : ''}`.trim()}
            />
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    </footer>
  );
};
