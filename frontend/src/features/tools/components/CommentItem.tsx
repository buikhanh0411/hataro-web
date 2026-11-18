import React from 'react';
import { Trash2 } from 'lucide-react';
import type { ToolCommentItem } from '../../../types';

interface CommentItemProps {
  comment: ToolCommentItem;
  isMine: boolean;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  onRequestDelete: (commentId: number) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (commentId: number) => void;
}

export const CommentItem: React.FC<CommentItemProps> = ({
  comment,
  isMine,
  isConfirmingDelete,
  isDeleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) => {
  return (
    <div className="p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] space-y-1 text-xs">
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
          {isMine && !isConfirmingDelete && (
            <button
              type="button"
              onClick={() => onRequestDelete(comment.id)}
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
      {isMine && isConfirmingDelete && (
        <div className="flex items-center gap-2 pt-1 text-[11px]">
          <span className="text-[var(--text-muted)]">Xoá bình luận này?</span>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onConfirmDelete(comment.id)}
            className="px-2 py-0.5 bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? '...' : 'Xoá'}
          </button>
          <button
            type="button"
            onClick={onCancelDelete}
            className="px-2 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            Giữ lại
          </button>
        </div>
      )}
    </div>
  );
};
