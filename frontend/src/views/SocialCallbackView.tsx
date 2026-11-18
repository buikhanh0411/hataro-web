import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { exchangeSocialCode } from '../api/auth';
import { PageContainer } from '../components/layout/PageContainer';
import { FormError } from '../components/ui/FormError';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../hooks/usePageMeta';
import { extractAccessToken } from '../utils/auth';

export const SocialCallbackView: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);

  usePageMeta({ title: 'Hoàn tất đăng nhập', path: '/login/callback', noindex: true });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const provider = params.get('state') === 'github' ? 'github' : 'google';

    if (!code) {
      setError(
        params.get('error_description') ||
          params.get('error') ||
          'Thiếu mã xác thực từ nhà cung cấp.',
      );
      return;
    }

    let cancelled = false;

    exchangeSocialCode(provider, code)
      .then(async (data) => {
        if (cancelled) return;
        const access = extractAccessToken(data);
        await login(access, data.user?.username, provider);
        navigate('/', { replace: true });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
      });

    return () => {
      cancelled = true;
    };
  }, [login, navigate]);

  return (
    <PageContainer maxWidth="sm">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-3 font-mono text-xs">
        {error ? (
          <>
            <FormError message={error} />
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-3 py-1.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              Quay lại
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2 text-[var(--text-muted)]">
            <Spinner className="py-0 [&>div]:w-3 [&>div]:h-3" />
            <span>Đang đăng nhập...</span>
          </div>
        )}
      </div>
    </PageContainer>
  );
};
