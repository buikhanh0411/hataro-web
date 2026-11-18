import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { ToolCommentItem } from '../../types';
import { formatDateTime } from '../../utils/format';

interface CommentItemProps {
  comment: ToolCommentItem;
  canDelete: boolean;
  deleting: boolean;
  onDelete: (id: number) => void;
}

export const CommentItem: React.FC<CommentItemProps> = ({
  comment,
  canDelete,
  deleting,
  onDelete,
}) => {
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="p-3 border border-[var(--border-main)] bg-[var(--bg-subtle)] space-y-1 text-xs">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-bold text-[var(--text-heading)]">{comment.author}</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[var(--text-muted)]">
            {formatDateTime(comment.created_at)}
          </span>
          {canDelete && !confirm && (
            <button
              type="button"
              onClick={() => setConfirm(true)}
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
      {canDelete && confirm && (
        <div className="flex items-center gap-2 pt-1 text-[11px]">
          <span className="text-[var(--text-muted)]">Xoá bình luận này?</span>
          <button
            type="button"
            disabled={deleting}
            onClick={() => onDelete(comment.id)}
            className="px-2 py-0.5 bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 cursor-pointer"
          >
            {deleting ? '...' : 'Xoá'}
          </button>
          <button
            type="button"
            onClick={() => setConfirm(false)}
            className="px-2 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            Giữ lại
          </button>
        </div>
      )}
    </div>
  );
};
