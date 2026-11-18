import React, { useState, useEffect } from 'react';
import { LogOut } from 'lucide-react';
import type { ToolCommentItem } from '../../../types';
import { AuthModal, useAuth } from '../../auth';
import { addToolComment, deleteToolComment } from '../api/toolsApi';
import { ApiError } from '../../../shared/api/client';
import { CommentForm } from './CommentForm';
import { CommentItem } from './CommentItem';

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
        logout();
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
        logout();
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
              onClick={logout}
              className="hover:text-[var(--text-heading)] cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      <CommentForm
        token={token}
        content={content}
        onContentChange={setContent}
        isSubmitting={isSubmitting}
        errorMsg={errorMsg}
        onSubmit={handleCommentSubmit}
        onOpenAuth={() => setShowAuth(true)}
      />

      <div className="space-y-2 font-mono">
        {comments.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-main)]">
            Chưa có bình luận.
          </div>
        ) : (
          comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              isMine={Boolean(token && comment.author === currentUser)}
              isConfirmingDelete={confirmDeleteId === comment.id}
              isDeleting={deletingId === comment.id}
              onRequestDelete={setConfirmDeleteId}
              onCancelDelete={() => setConfirmDeleteId(null)}
              onConfirmDelete={handleDeleteComment}
            />
          ))
        )}
      </div>

      <AuthModal open={showAuth} onClose={() => setShowAuth(false)} />
    </div>
  );
};
