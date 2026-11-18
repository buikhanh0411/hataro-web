import React from 'react';
import { socialLoginUrl } from '../api/authApi';

const SOCIAL_PROVIDERS = ['google', 'github'] as const;

export const SocialAuthButtons: React.FC = () => {
  return (
    <>
      <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
        <span className="flex-1 border-t border-[var(--border-main)]" />
        hoặc
        <span className="flex-1 border-t border-[var(--border-main)]" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {SOCIAL_PROVIDERS.map((provider) => (
          <button
            key={provider}
            type="button"
            onClick={() => {
              window.location.href = socialLoginUrl(provider);
            }}
            className="py-2 border border-[var(--border-main)] hover:border-[var(--accent)] text-xs capitalize transition-colors cursor-pointer"
          >
            {provider}
          </button>
        ))}
      </div>
    </>
  );
};
