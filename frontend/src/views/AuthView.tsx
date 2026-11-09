import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthForm } from '../components/auth/AuthForm';

export const AuthView: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="w-full max-w-sm mx-auto animate-page-slide-in-right">
      <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4">
        <h3 className="text-xs font-mono font-bold text-[var(--text-heading)]">
          Tài khoản
        </h3>
        <AuthForm onSuccess={() => navigate('/')} />
      </div>
    </div>
  );
};
