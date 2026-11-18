import React from 'react';
import { Package } from 'lucide-react';
import type { ToolDetailItem } from '../../../types';
import { toTitleCase } from '../../../utils/text';

interface ToolHeroImageProps {
  product: ToolDetailItem;
}

export const ToolHeroImage: React.FC<ToolHeroImageProps> = ({ product }) => {
  const name = product.name || product.title;
  return (
    <div className="relative border border-[var(--border-main)] bg-[var(--bg-subtle)] aspect-video flex items-center justify-center">
      {product.images && product.images.length > 0 ? (
        <img src={product.images[0].image_url} alt={name} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="w-14 h-14 border border-[var(--border-main)] flex items-center justify-center text-[var(--accent)]">
            <Package className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-[var(--text-heading)] font-mono">{name}</h3>
          <p className="text-xs text-[var(--text-muted)] font-mono tracking-wider">
            {toTitleCase(product.tag)}
          </p>
        </div>
      )}
    </div>
  );
};
