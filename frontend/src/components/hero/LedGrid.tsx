import React from 'react';
import { LedCell } from './LedCell';

interface LedGridProps {
  totalLeds: number;
  activeWhite: Set<number>;
  activeRed: Set<number>;
  onHover: (index: number) => void;
  onClick: (index: number) => void;
}

export const LedGrid: React.FC<LedGridProps> = ({
  totalLeds,
  activeWhite,
  activeRed,
  onHover,
  onClick,
}) => {
  const cells = Array.from({ length: totalLeds }, (_, i) => i);

  return (
    <div
      className="grid gap-1 p-2 rounded-xl border border-zinc-800 bg-black"
      style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}
    >
      {cells.map((i) => (
        <LedCell
          key={i}
          index={i}
          isWhite={activeWhite.has(i)}
          isRed={activeRed.has(i)}
          onHover={onHover}
          onClick={onClick}
        />
      ))}
    </div>
  );
};
