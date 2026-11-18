import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { ToolImageItem } from '../../../types';

interface ImageGalleryProps {
  images: ToolImageItem[];
  title?: string;
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ images, title }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!images || images.length === 0) {
    return (
      <div className="p-6 border border-dashed border-[var(--border-main)] bg-[var(--bg-card)] text-center text-xs text-[var(--text-muted)] font-mono">
        Chưa có ảnh.
      </div>
    );
  }

  const currentImage = images[selectedIndex] || images[0];

  return (
    <div className="space-y-2">
      <div className="relative border border-[var(--border-main)] bg-[var(--bg-subtle)] aspect-video flex items-center justify-center group">
        <img
          src={currentImage.image_url}
          alt={currentImage.caption || title || 'Screenshot'}
          className="w-full h-full object-cover"
        />

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="absolute top-2 right-2 px-2 py-1 bg-[var(--bg-card)]/90 text-[10px] font-mono text-[var(--text-main)] border border-[var(--border-main)] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          Phóng to
        </button>
      </div>

      {images.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {images.map((img, idx) => (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`relative shrink-0 w-20 h-14 overflow-hidden border transition-colors cursor-pointer ${
                selectedIndex === idx
                  ? 'border-[var(--accent)]'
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

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute -top-10 right-0 p-1.5 text-white hover:text-[var(--accent)] cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={currentImage.image_url}
              alt={currentImage.caption || 'Expanded'}
              className="max-h-[80vh] w-auto border border-[var(--border-main)] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
