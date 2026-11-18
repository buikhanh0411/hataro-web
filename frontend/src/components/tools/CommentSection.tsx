import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import type { ToolCommentItem } from '../../types';
import { AuthModal } from '../auth/AuthModal';
import { EmptyState } from '../ui/EmptyState';
import { FormError } from '../ui/FormError';
import { CommentItem } from './CommentItem';
import { addToolComment, deleteToolComment } from '../../api/tools';
import { ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

interface CommentSectionProps {
  slug: string;
  comments: ToolCommentItem[];
  onCommentAdded?: (newComment: ToolCommentItem) => void;
}

export const CommentSection: React.FC<CommentSectionProps> = ({
  slug,
  comments: initialComments,
  onCommentAdded,
}) => {
  const { token, username: currentUser, logout } = useAuth();
  const [comments, setComments] = useState<ToolCommentItem[]>(initialComments);
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    setComments(initialComments);
  }, [initialComments]);

  const handleAuthError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      logout();
      setErrorMsg('Phiên đăng nhập hết hạn.');
      return true;
    }
    setErrorMsg(err instanceof Error ? err.message : 'Đã có lỗi xảy ra.');
    return false;
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || !token) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const newComment = await addToolComment(slug, content.trim(), token);
      setComments((prev) => [newComment, ...prev]);
      setContent('');
      onCommentAdded?.(newComment);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!token) return;
    setDeletingId(commentId);
    setErrorMsg(null);

    try {
      await deleteToolComment(slug, commentId, token);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      handleAuthError(err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
        <span className="text-[11px] font-mono font-bold text-[var(--text-heading)] tracking-wider">
          Bình luận ({comments.length})
        </span>
        {currentUser && (
          <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
            <span>{currentUser}</span>
            <button
              type="button"
              onClick={logout}
              className="hover:text-[var(--text-heading)] cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {token ? (
        <form onSubmit={handleCommentSubmit} className="space-y-2 font-mono">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            placeholder="Viết bình luận..."
            className="w-full p-3 border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors"
          />
          {errorMsg && <FormError message={errorMsg} />}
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
      ) : (
        <div className="flex items-center justify-between gap-3 p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] font-mono">
          <span className="text-xs text-[var(--text-main)]">Bạn cần đăng nhập để tiếp tục</span>
          <button
            type="button"
            onClick={() => setShowAuth(true)}
            className="px-3 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            Đăng nhập
          </button>
        </div>
      )}

      <div className="space-y-2 font-mono">
        {comments.length === 0 ? (
          <EmptyState>Chưa có bình luận.</EmptyState>
        ) : (
          comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              canDelete={Boolean(token && comment.author === currentUser)}
              deleting={deletingId === comment.id}
              onDelete={handleDeleteComment}
            />
          ))
        )}
      </div>

      <AuthModal open={showAuth} onClose={() => setShowAuth(false)} />
    </div>
  );
};
