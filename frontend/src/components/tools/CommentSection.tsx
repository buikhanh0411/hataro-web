import React, { useState, useEffect } from 'react';
import { ToolCommentItem } from '../../types';
import { AlertCircle, LogOut, Trash2 } from 'lucide-react';
import { AuthModal } from '../auth/AuthModal';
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    setComments(initialComments);
  }, [initialComments]);

  const handleLogout = () => {
    logout();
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
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        setErrorMsg('Phiên đăng nhập hết hạn.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi gửi bình luận.');
      }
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
      setConfirmDeleteId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xoá bình luận.');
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
              onClick={handleLogout}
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
      ) : (
        <div className="flex items-center justify-between gap-3 p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] font-mono">
          <span className="text-xs text-[var(--text-main)]">
            Bạn cần đăng nhập để tiếp tục
          </span>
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
          <div className="py-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-main)]">
            Chưa có bình luận.
          </div>
        ) : (
          comments.map((comment) => {
            const isMine = token && comment.author === currentUser;
            return (
              <div
                key={comment.id}
                className="p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] space-y-1 text-xs"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[var(--text-heading)]">{comment.author}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {new Date(comment.created_at).toLocaleString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </span>
                    {isMine && confirmDeleteId !== comment.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(comment.id)}
                        className="text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                        title="Xoá bình luận"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[var(--text-main)] leading-relaxed whitespace-pre-line">
                  {comment.content}
                </p>
                {isMine && confirmDeleteId === comment.id && (
                  <div className="flex items-center gap-2 pt-1 text-[11px]">
                    <span className="text-[var(--text-muted)]">Xoá bình luận này?</span>
                    <button
                      type="button"
                      disabled={deletingId === comment.id}
                      onClick={() => handleDeleteComment(comment.id)}
                      className="px-2 py-0.5 bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 cursor-pointer"
                    >
                      {deletingId === comment.id ? '...' : 'Xoá'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Giữ lại
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
      />
    </div>
  );
};
