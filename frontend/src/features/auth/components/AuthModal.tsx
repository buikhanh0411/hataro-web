import React from 'react';
import { X } from 'lucide-react';
import { AuthForm } from './AuthForm';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (username: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="relative w-full max-w-sm border border-[var(--border-main)] bg-[var(--bg-card)] p-5 space-y-4 animate-page-slide-in-right">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-mono font-bold text-[var(--text-heading)]">
            Tài khoản
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-heading)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AuthForm
          onSuccess={(username) => {
            onSuccess?.(username);
            onClose();
          }}
        />
      </div>
    </div>
  );
};
