import React from 'react';
import { SOCIAL_CONTACTS } from '../../data/social';

export const AboutView: React.FC = () => {
  return (
    <main className="space-y-2.5">
      <div className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] space-y-3 transition-colors shadow-sm">
        <div className="text-xs text-[var(--text-main)] leading-relaxed">
          <span className="text-[var(--text-heading)] font-bold">Bùi Khanh (Hataro)</span> — Independent developer & builder.
        </div>

        <div className="pt-2 border-t border-[var(--border-main)] flex flex-col gap-2 text-xs">
          {SOCIAL_CONTACTS.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target={item.url.startsWith('http') ? '_blank' : undefined}
              rel={item.url.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="p-2.5 rounded-lg border border-[var(--border-main)] hover:border-[var(--accent)] bg-[var(--bg-card-hover)] flex justify-between items-center text-[var(--text-main)] hover:text-[var(--text-heading)] transition-colors"
            >
              <span className="flex items-center gap-2">
                {item.iconName === 'github' && (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                )}
                {item.iconName === 'facebook' && (
                  <svg className="w-4 h-4 text-[var(--accent)]" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                )}
                {item.iconName === 'mail' && (
                  <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                )}
                <span>{item.label}</span>
              </span>
              <span className="text-[var(--accent)] text-[11px] font-mono">{item.handle}</span>
            </a>
          ))}
        </div>
      </div>
    </main>
  );
};
