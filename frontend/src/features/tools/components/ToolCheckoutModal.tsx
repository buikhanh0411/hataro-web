import React from 'react';
import { X } from 'lucide-react';
import type { ToolDetailItem } from '../../../types';

interface ToolCheckoutModalProps {
  open: boolean;
  product: ToolDetailItem;
  unitPrice: number;
  onClose: () => void;
}

export const ToolCheckoutModal: React.FC<ToolCheckoutModalProps> = ({
  open,
  product,
  unitPrice,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="relative max-w-md w-full border border-[var(--border-main)] bg-[var(--bg-card)] p-6 font-mono space-y-4 animate-page-slide-in-right">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--text-muted)] hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1">
          <h3 className="text-base font-bold text-[var(--text-heading)]">
            Quét mã để thanh toán
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {product.name || product.title}
          </p>
        </div>

        <div className="p-4 border border-[var(--border-main)] bg-white flex flex-col items-center justify-center">
          <img
            src={`https://api.vietqr.io/image/970422-0397554865-O6iQcK7.jpg?amount=${unitPrice}&addInfo=HATARO%20${product.slug}&accountName=BUI%20KHANH`}
            alt="VietQR"
            className="w-48 h-48 object-contain"
          />
        </div>

        <div className="space-y-1.5 text-xs bg-[var(--bg-subtle)] p-3 border border-[var(--border-main)]">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Ngân hàng:</span>
            <strong className="text-[var(--text-heading)]">MB Bank</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Số tài khoản:</span>
            <strong className="text-[var(--text-heading)]">0397554865</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Chủ tài khoản:</span>
            <strong className="text-[var(--text-heading)]">Hataro</strong>
          </div>
          <div className="flex justify-between border-t border-[var(--border-main)] pt-1 font-bold">
            <span className="text-[var(--text-heading)]">Số tiền:</span>
            <span className="text-[var(--accent)]">{unitPrice.toLocaleString('vi-VN')} ₫</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-xs transition-colors cursor-pointer"
        >
          Tôi đã chuyển khoản
        </button>
      </div>
    </div>
  );
};
