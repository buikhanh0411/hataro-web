export const FIELD_CLASS =
  'w-full px-3 py-1.5 border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none';

export const GENDER_OPTIONS = [
  { value: 'female', label: 'Nữ' },
  { value: 'male', label: 'Nam' },
  { value: 'nonbinary', label: 'Phi nhị giới' },
  { value: 'undisclosed', label: 'Không muốn trả lời' },
] as const;

export const GENDER_LABELS: Record<string, string> = Object.fromEntries(
  GENDER_OPTIONS.map((option) => [option.value, option.label]),
);
