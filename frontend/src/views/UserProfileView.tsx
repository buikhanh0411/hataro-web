import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { User as UserIcon } from 'lucide-react';
import type { ProfileUpdatePayload } from '../api/auth';
import { fetchMe, updateMe } from '../api/auth';
import { emitAuthChange } from '../utils/auth';
import { useAuth } from '../context/AuthContext';
import { ProviderLogo } from '../components/header/ProviderLogo';

const GENDER_LABELS: Record<string, string> = {
  female: 'Nữ',
  male: 'Nam',
  nonbinary: 'Phi nhị giới',
  undisclosed: 'Không muốn trả lời',
};

const FIELD_CLASS =
  'w-full px-3 py-1.5 border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none';

export const UserProfileView: React.FC = () => {
  const { token, profile, provider } = useAuth();
  const [form, setForm] = useState({ display_name: '', avatar_url: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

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

  useEffect(() => {
    setForm({
      display_name: profile?.display_name || '',
      avatar_url: profile?.avatar_url || '',
      bio: profile?.bio || '',
    });
  }, [profile?.display_name, profile?.avatar_url, profile?.bio]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setMessage(null);

    const payload: ProfileUpdatePayload = {
      display_name: form.display_name.trim(),
      avatar_url: form.avatar_url.trim(),
      bio: form.bio.trim(),
    };

    try {
      const data = await updateMe(token, payload);
      localStorage.setItem('hataro_profile', JSON.stringify(data));
      emitAuthChange();
      setMessage('Đã lưu.');
    } catch (err) {
      setMessage(err instanceof Error ? `Lỗi: ${err.message}` : 'Lỗi: Không lưu được.');
    } finally {
      setSaving(false);
    }
  };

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

  const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
  const rows: Array<[string, React.ReactNode]> = [
    ['Tên hiển thị', profile.display_name || '—'],
    ['Họ tên', fullName || '—'],
    ['Email', profile.email || '—'],
    [
      'Ngày sinh',
      profile.date_of_birth
        ? new Date(profile.date_of_birth).toLocaleDateString('vi-VN')
        : '—',
    ],
    ['Giới tính', GENDER_LABELS[profile.gender ?? ''] || '—'],
    ['Bio', profile.bio || '—'],
  ];

  return (
    <div className="w-full max-w-sm mx-auto animate-page-slide-in-right">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4 font-mono text-xs">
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

        <div className="space-y-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-3">
              <span className="w-24 shrink-0 text-[var(--text-muted)]">{label}</span>
              <span className="text-[var(--text-main)] break-words">{value}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-3 border-t border-[var(--border-main)] text-[10px] text-[var(--text-muted)]">
          <UserIcon className="w-3 h-3" />
          Đăng nhập qua
          <ProviderLogo provider={provider} />
        </div>

        <form
          onSubmit={handleSave}
          className="space-y-2 pt-3 border-t border-[var(--border-main)]"
        >
          <p className="text-[10px] text-[var(--text-muted)]">Chỉnh sửa (lưu vào DB)</p>
          <input
            type="text"
            minLength={3}
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            placeholder="Tên hiển thị"
            className={FIELD_CLASS}
          />
          <input
            type="url"
            value={form.avatar_url}
            onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
            placeholder="Avatar URL (https://...)"
            className={FIELD_CLASS}
          />
          <textarea
            rows={2}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Bio"
            className={FIELD_CLASS}
          />
          {message && (
            <p
              className={`text-[11px] ${
                message.startsWith('Lỗi') ? 'text-red-400' : 'text-[var(--accent)]'
              }`}
            >
              {message}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? '...' : 'Lưu'}
          </button>
        </form>
      </div>
    </div>
  );
};
