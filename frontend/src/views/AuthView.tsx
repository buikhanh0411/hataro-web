import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthForm } from '../components/auth/AuthForm';
import { PageContainer } from '../components/layout/PageContainer';
import { usePageMeta } from '../hooks/usePageMeta';

export const AuthView: React.FC = () => {
  const navigate = useNavigate();
  usePageMeta({
    title: 'Đăng nhập',
    description: 'Đăng nhập tài khoản Hataro',
    path: '/login',
    noindex: true,
  });

  return (
    <PageContainer maxWidth="sm">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4">
        <h3 className="text-xs font-mono font-bold text-[var(--text-heading)]">Tài khoản</h3>
        <AuthForm onSuccess={() => navigate('/')} />
      </div>
    </PageContainer>
  );
};
