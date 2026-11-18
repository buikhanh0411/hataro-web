import React from 'react';
import { SOCIAL_CONTACTS } from '../data/social';
import { SocialIcon } from '../components/ui/SocialIcon';
import { usePageMeta } from '../hooks/usePageMeta';

export const AboutView: React.FC = () => {
  usePageMeta({
    title: 'Về tôi',
    description:
      'Hataro — independent developer & builder. Tạo công cụ, dự án và sản phẩm tối giản.',
    path: '/about',
    keywords: ['hataro', 'about', 'developer', 'builder', 'portfolio'],
  });
  return (
    <main className="space-y-2.5">
      <div className="p-4 border border-[var(--border-main)] bg-[var(--bg-card)] space-y-3 transition-colors">
        <div className="text-xs text-[var(--text-main)] leading-relaxed">
          <span className="text-[var(--text-heading)] font-bold">Hataro</span> — Independent
          developer & builder.
        </div>

        <div className="pt-2 flex flex-col gap-2 text-xs">
          {SOCIAL_CONTACTS.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target={item.url.startsWith('http') ? '_blank' : undefined}
              rel={item.url.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="p-2.5 border border-[var(--border-main)] hover:border-[var(--accent)] flex justify-between items-center text-[var(--text-main)] hover:text-[var(--text-heading)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <SocialIcon iconName={item.iconName} className="w-4 h-4" />
                <span>{item.label}</span>
              </span>
              <span className="text-[var(--text-muted)] text-[11px] font-mono">{item.handle}</span>
            </a>
          ))}
        </div>
      </div>
    </main>
  );
};
