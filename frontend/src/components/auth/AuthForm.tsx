import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { loginRequest, registerRequest, socialLoginUrl } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';

interface AuthFormProps {
  onSuccess?: (username: string) => void;
}

const FIELD_CLASS =
  'w-full px-3 py-1.5 border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none';

const SOCIAL_PROVIDERS = ['google', 'github'] as const;

const GENDER_OPTIONS = [
  { value: 'female', label: 'Nữ' },
  { value: 'male', label: 'Nam' },
  { value: 'nonbinary', label: 'Phi nhị giới' },
  { value: 'undisclosed', label: 'Không muốn trả lời' },
] as const;

export const AuthForm: React.FC<AuthFormProps> = ({ onSuccess }) => {
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<string>('undisclosed');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const isLogin = mode === 'login';

    try {
      const data = isLogin
        ? await loginRequest(username, password)
        : await registerRequest({
            username,
            email,
            password,
            password_confirm: password,
            display_name: displayName.trim(),
            date_of_birth: dateOfBirth,
            gender,
          });

      const access = data.access ?? data.tokens?.access;
      if (!access) throw new Error('Đăng nhập thất bại.');

      await login(access, username);
      setPassword('');
      onSuccess?.(username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 font-mono">
      <div className="flex items-center gap-3 text-[11px]">
        {(['login', 'register'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setMode(tab);
              setError(null);
            }}
            className={`px-2 py-0.5 transition-colors cursor-pointer ${
              mode === tab
                ? 'text-[var(--accent)] font-semibold underline'
                : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
            }`}
          >
            {tab === 'login' ? 'Đăng nhập' : 'Đăng ký'}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <input
          type="text"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          className={FIELD_CLASS}
        />
        {mode === 'register' && (
          <>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className={FIELD_CLASS}
            />
            <input
              type="text"
              required
              minLength={3}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Chúng tôi có thể gọi bạn là gì đây >3"
              className={FIELD_CLASS}
            />
            <input
              type="date"
              required
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className={FIELD_CLASS}
            />
            <select
              required
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className={FIELD_CLASS}
            >
              {GENDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mật khẩu"
          className={FIELD_CLASS}
        />

        {error && (
          <p className="text-[11px] text-red-400 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
        >
          {loading ? '...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
        </button>
      </form>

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
    </div>
  );
};
