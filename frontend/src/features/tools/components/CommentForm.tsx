import React from 'react';
import { AlertCircle } from 'lucide-react';

interface CommentFormProps {
  token: string | null;
  content: string;
  onContentChange: (value: string) => void;
  isSubmitting: boolean;
  errorMsg: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onOpenAuth: () => void;
}

export const CommentForm: React.FC<CommentFormProps> = ({
  token,
  content,
  onContentChange,
  isSubmitting,
  errorMsg,
  onSubmit,
  onOpenAuth,
}) => {
  if (!token) {
    return (
      <div className="flex items-center justify-between gap-3 p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] font-mono">
        <span className="text-xs text-[var(--text-main)]">
          Bạn cần đăng nhập để tiếp tục
        </span>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-3 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          Đăng nhập
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2 font-mono">
      <textarea
        value={content}
        onChange={(e) => onContentChange(e.target.value)}
        rows={3}
        placeholder="Viết bình luận..."
        className="w-full p-3 border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors"
      />
      {errorMsg && (
        <p className="text-xs text-red-400 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5" />
          {errorMsg}
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting || !content.trim()}
          className="px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isSubmitting ? '...' : 'Gửi'}
        </button>
      </div>
    </form>
  );
};
