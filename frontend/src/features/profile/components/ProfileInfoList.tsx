import React from 'react';
import { User as UserIcon } from 'lucide-react';
import type { AuthProviderType, HataroProfile } from '../../auth';
import { ProviderLogo } from '../../layout';

const GENDER_LABELS: Record<string, string> = {
  female: 'Nữ',
  male: 'Nam',
  nonbinary: 'Phi nhị giới',
  undisclosed: 'Không muốn trả lời',
};

interface ProfileInfoListProps {
  profile: HataroProfile;
  provider: AuthProviderType;
}

export const ProfileInfoList: React.FC<ProfileInfoListProps> = ({
  profile,
  provider,
}) => {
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
    <>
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
    </>
  );
};
