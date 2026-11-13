import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { exchangeSocialCode } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

export const SocialCallbackView: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const provider = params.get('state') || 'google';

    if (!code) {
      setError(
        params.get('error_description') ||
          params.get('error') ||
          'Thiếu mã xác thực từ nhà cung cấp.',
      );
      return;
    }

    let cancelled = false;

    const exchange = async () => {
      try {
        const data = await exchangeSocialCode(provider === 'github' ? 'github' : 'google', code);
        if (cancelled) return;

        const access = data.access ?? data.tokens?.access;
        if (!access) throw new Error('Đăng nhập thất bại.');

        await login(access, data.user?.username, provider === 'github' ? 'github' : 'google');
        navigate('/', { replace: true });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
      }
    };

    exchange();
    return () => {
      cancelled = true;
    };
  }, [login, navigate]);

  return (
    <div className="w-full max-w-sm mx-auto animate-page-slide-in-right">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-3 font-mono text-xs">
        {error ? (
          <>
            <p className="text-red-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-3 py-1.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              Quay lại
            </button>
          </>
        ) : (
          <p className="flex items-center gap-2 text-[var(--text-muted)]">
            <span className="w-3 h-3 border-2 border-[var(--accent)] border-t-transparent animate-spin" />
            Đang đăng nhập...
          </p>
        )}
      </div>
    </div>
  );
};
