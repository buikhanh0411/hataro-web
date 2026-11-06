import React, { useState, useEffect } from 'react';
import { ProductCommentItem } from '../../types';
import { MessageSquare, Send, User, Lock, Mail, LogOut, AlertCircle } from 'lucide-react';

interface CommentSectionProps {
  slug: string;
  comments: ProductCommentItem[];
  apiBaseUrl: string;
  onCommentAdded?: (newComment: ProductCommentItem) => void;
}

export const CommentSection: React.FC<CommentSectionProps> = ({
  slug,
  comments: initialComments,
  apiBaseUrl,
  onCommentAdded,
}) => {
  const [comments, setComments] = useState<ProductCommentItem[]>(initialComments);
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auth State (JWT)
  const [token, setToken] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('hataro_token') : null;
  });
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('hataro_user') : null;
  });

  // Auth Form State (Login / Register modal or panel)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authUsername, setAuthUsername] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setComments(initialComments);
  }, [initialComments]);

  const handleLogout = () => {
    localStorage.removeItem('hataro_token');
    localStorage.removeItem('hataro_user');
    setToken(null);
    setCurrentUser(null);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
      if (authMode === 'login') {
        const res = await fetch(`${apiBaseUrl}/api/auth/token/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: authUsername,
            password: authPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || 'Tên đăng nhập hoặc mật khẩu không chính xác.');
        }

        localStorage.setItem('hataro_token', data.access);
        localStorage.setItem('hataro_user', authUsername);
        setToken(data.access);
        setCurrentUser(authUsername);
        setAuthPassword('');
      } else {
        const res = await fetch(`${apiBaseUrl}/api/auth/register/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: authUsername,
            email: authEmail,
            password: authPassword,
            password_confirm: authPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const firstErr = Object.values(data)[0];
          throw new Error(Array.isArray(firstErr) ? firstErr[0] : 'Đăng ký thất bại. Vui lòng kiểm tra lại.');
        }

        localStorage.setItem('hataro_token', data.tokens.access);
        localStorage.setItem('hataro_user', data.user.username);
        setToken(data.tokens.access);
        setCurrentUser(data.user.username);
        setAuthPassword('');
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setAuthError(err.message);
      } else {
        setAuthError('Đã có lỗi xảy ra.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || !token) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`${apiBaseUrl}/api/products/${slug}/comments/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: content.trim() }),
      });

      if (res.status === 401) {
        handleLogout();
        throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }

      if (!res.ok) {
        throw new Error('Không thể gửi bình luận lúc này.');
      }

      const newComment: ProductCommentItem = await res.json();
      setComments((prev) => [newComment, ...prev]);
      setContent('');
      if (onCommentAdded) {
        onCommentAdded(newComment);
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Lỗi gửi bình luận.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-sm space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
        <span className="text-[11px] font-mono font-bold text-[var(--text-heading)] uppercase tracking-wider flex items-center gap-2">
          <MessageSquare className="w-3.5 h-3.5 text-[var(--accent)]" />
          Bình luận & Thảo luận ({comments.length})
        </span>
        {currentUser && (
          <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
            <span>Chào, <strong className="text-[var(--text-heading)]">{currentUser}</strong></span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-red-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              Đăng xuất
            </button>
          </div>
        )}
      </div>

      {/* Form Viết Comment Hoặc Yêu Cầu Đăng Nhập */}
      {token ? (
        <form onSubmit={handleCommentSubmit} className="space-y-3 font-mono">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            placeholder="Chia sẻ nhận xét, câu hỏi hoặc đánh giá của bạn về dự án này..."
            className="w-full p-3 rounded-lg border border-[var(--border-main)] focus:border-[var(--accent)] bg-[var(--bg-subtle)] text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition-colors"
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              {isSubmitting ? 'Đang gửi...' : 'Gửi bình luận'}
            </button>
          </div>
        </form>
      ) : (
        /* Box Đăng Nhập / Đăng Ký Gọn Gàng Chuẩn Water.css */
        <div className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-subtle)] space-y-4 font-mono">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-main)] font-medium">
              Bạn cần đăng nhập để tham gia thảo luận:
            </span>
            <div className="flex items-center gap-1 bg-[var(--bg-card)] p-0.5 rounded-lg border border-[var(--border-main)] text-[11px]">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(null); }}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthError(null); }}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
                }`}
              >
                Đăng ký
              </button>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <div className="relative">
              <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                required
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                placeholder="Tên đăng nhập (username)"
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {authMode === 'register' && (
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Địa chỉ Email"
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            )}

            <div className="relative">
              <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="password"
                required
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)] text-xs text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {authError && (
              <p className="text-[11px] text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold disabled:opacity-50 transition-all cursor-pointer"
            >
              {authLoading
                ? 'Đang xử lý...'
                : authMode === 'login'
                ? 'Đăng nhập ngay'
                : 'Tạo tài khoản'}
            </button>
          </form>
        </div>
      )}

      {/* Danh Sách Comments */}
      <div className="space-y-3 font-mono">
        {comments.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-main)] rounded-lg">
            Chưa có bình luận nào. Hãy là người đầu tiên để lại ý kiến!
          </div>
        ) : (
          comments.map((comment) => (
            <div
              key={comment.id}
              className="p-3 rounded-lg border border-[var(--border-main)]/70 bg-[var(--bg-subtle)] space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[var(--text-heading)] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] inline-block" />
                  {comment.author}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {new Date(comment.created_at).toLocaleString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <p className="text-[var(--text-main)] leading-relaxed whitespace-pre-line pl-3.5">
                {comment.content}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
