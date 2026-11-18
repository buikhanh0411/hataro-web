import React, { useEffect, useState } from 'react';
import {
  emitAuthChange,
  updateMe,
  type HataroProfile,
  type ProfileUpdatePayload,
} from '../../auth';

const FIELD_CLASS =
  'w-full px-3 py-1.5 border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none';

interface ProfileEditFormProps {
  profile: HataroProfile;
  token: string | null;
}

export const ProfileEditForm: React.FC<ProfileEditFormProps> = ({ profile, token }) => {
  const [form, setForm] = useState({ display_name: '', avatar_url: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      display_name: profile.display_name || '',
      avatar_url: profile.avatar_url || '',
      bio: profile.bio || '',
    });
  }, [profile.display_name, profile.avatar_url, profile.bio]);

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

  return (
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
  );
};
