import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { emitAuthChange, fetchMe, useAuth } from '../../auth';
import { ProfileHeader } from '../components/ProfileHeader';
import { ProfileInfoList } from '../components/ProfileInfoList';
import { ProfileEditForm } from '../components/ProfileEditForm';

export const UserProfileView: React.FC = () => {
  const { token, profile, provider } = useAuth();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    fetchMe(token)
      .then((me) => {
        if (cancelled) return;
        localStorage.setItem('hataro_profile', JSON.stringify(me));
        emitAuthChange();
      })
      .catch(() => {
        // giữ dữ liệu từ localStorage
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!profile) {
    return (
      <div className="w-full max-w-sm mx-auto animate-page-slide-in-right">
        <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-3 font-mono text-xs">
          <p className="text-[var(--text-muted)]">Bạn cần đăng nhập để xem trang cá nhân.</p>
          <Link
            to="/login"
            className="inline-block px-3 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold transition-colors"
          >
            Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm mx-auto animate-page-slide-in-right">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4 font-mono text-xs">
        <ProfileHeader profile={profile} provider={provider} />
        <ProfileInfoList profile={profile} provider={provider} />
        <ProfileEditForm profile={profile} token={token} />
      </div>
    </div>
  );
};
