import React from 'react';
import { Package } from 'lucide-react';
import type { ToolDetailItem } from '../../../types';
import { toTitleCase } from '../../../shared/utils/text';
import { ImageGallery } from './ImageGallery';

interface ToolHeroMediaProps {
  product: ToolDetailItem;
}

export const ToolHeroMedia: React.FC<ToolHeroMediaProps> = ({ product }) => {
  const displayName = product.name || product.title;

  return (
    <div className="border border-[var(--border-main)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
      <div className="relative border border-[var(--border-main)] bg-[var(--bg-subtle)] aspect-video flex items-center justify-center">
        {product.images && product.images.length > 0 ? (
          <img
            src={product.images[0].image_url}
            alt={displayName}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="w-14 h-14 border border-[var(--border-main)] flex items-center justify-center text-[var(--accent)]">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-[var(--text-heading)] font-mono">
              {displayName}
            </h3>
            <p className="text-xs text-[var(--text-muted)] font-mono tracking-wider">
              {toTitleCase(product.tag)}
            </p>
          </div>
        )}
      </div>

      {product.images && product.images.length > 1 && (
        <ImageGallery images={product.images} title={displayName} />
      )}
    </div>
  );
};
