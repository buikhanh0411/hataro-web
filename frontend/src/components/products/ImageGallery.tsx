import React, { useState } from 'react';
import { ProductImageItem } from '../../types';
import { Image as ImageIcon, Maximize2, X } from 'lucide-react';

interface ImageGalleryProps {
  images: ProductImageItem[];
  title?: string;
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ images, title }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!images || images.length === 0) {
    return (
      <div className="p-8 rounded-xl border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono flex flex-col items-center gap-2">
        <ImageIcon className="w-5 h-5 text-[var(--text-muted)]" />
        <span>Chưa có ảnh chụp màn hình cho sản phẩm này.</span>
      </div>
    );
  }

  const currentImage = images[selectedIndex] || images[0];

  return (
    <div className="space-y-3">
      {/* Khung ảnh chính */}
      <div className="relative rounded-xl overflow-hidden border border-[var(--border-main)] bg-[var(--bg-subtle)] group aspect-video flex items-center justify-center">
        <img
          src={currentImage.image_url}
          alt={currentImage.caption || title || 'Product Screenshot'}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
        />

        {/* Nút phóng to */}
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="absolute top-3 right-3 p-2 rounded-lg bg-[var(--bg-card)]/80 hover:bg-[var(--bg-card)] text-[var(--text-main)] hover:text-[var(--accent)] border border-[var(--border-main)] transition-colors opacity-0 group-hover:opacity-100 shadow-sm cursor-pointer"
          title="Xem ảnh toàn màn hình"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* Caption */}
        {currentImage.caption && (
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-[var(--bg-subtle)]/95 to-transparent px-4 py-2 text-[11px] font-mono text-[var(--text-muted)]">
            {currentImage.caption}
          </div>
        )}
      </div>

      {/* Dãy ảnh thumbnails nếu có nhiều hơn 1 ảnh */}
      {images.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {images.map((img, idx) => (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`relative shrink-0 w-20 h-14 rounded-lg overflow-hidden border transition-all cursor-pointer ${
                selectedIndex === idx
                  ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30 scale-102'
                  : 'border-[var(--border-main)] opacity-70 hover:opacity-100'
              }`}
            >
              <img
                src={img.image_url}
                alt={img.caption || `Thumbnail ${idx + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Modal phóng to */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute -top-10 right-0 p-1.5 rounded-lg text-white hover:text-[var(--accent)] cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={currentImage.image_url}
              alt={currentImage.caption || 'Expanded'}
              className="max-h-[80vh] w-auto rounded-xl border border-[var(--border-main)] object-contain shadow-2xl"
            />
            {currentImage.caption && (
              <p className="mt-3 text-xs font-mono text-zinc-300 text-center">
                {currentImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
