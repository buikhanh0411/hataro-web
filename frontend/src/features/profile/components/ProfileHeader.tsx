import React, { useEffect, useState } from 'react';
import type { AuthProviderType, HataroProfile } from '../../auth';
import { ProviderLogo } from '../../layout';

interface ProfileHeaderProps {
  profile: HataroProfile;
  provider: AuthProviderType;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({ profile, provider }) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile.avatar_url]);

  return (
    <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-main)]">
      <div className="w-10 h-10 border border-[var(--border-main)] bg-[var(--bg-subtle)] flex items-center justify-center shrink-0">
        {profile.avatar_url && !avatarFailed ? (
          <img
            src={profile.avatar_url}
            alt={profile.username}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <ProviderLogo provider={provider} className="w-5 h-5" />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-[var(--text-heading)] truncate">
          {profile.display_name || profile.username}
        </p>
        <p className="text-[10px] text-[var(--text-muted)] truncate">
          @{profile.username}
        </p>
      </div>
    </div>
  );
};
