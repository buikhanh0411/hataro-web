import React from 'react';

interface LedCellProps {
  index: number;
  isWhite: boolean;
  isRed: boolean;
  onHover: (index: number) => void;
  onClick: (index: number) => void;
}

export const LedCell: React.FC<LedCellProps> = React.memo(
  ({ index, isWhite, isRed, onHover, onClick }) => {
    let stateClass = 'bg-zinc-900';
    let shadowStyle: React.CSSProperties = {};

    if (isRed) {
      stateClass = 'bg-red-600';
      shadowStyle = {
        boxShadow: '0 0 10px #dc2626, 0 0 20px rgba(220, 38, 38, 0.8)',
      };
    } else if (isWhite) {
      stateClass = 'bg-white';
      shadowStyle = {
        boxShadow: '0 0 10px #ffffff, 0 0 20px rgba(255, 255, 255, 0.7)',
      };
    }

    return (
      <div
        onMouseEnter={() => onHover(index)}
        onMouseDown={() => onClick(index)}
        style={shadowStyle}
        className={`w-full h-3 rounded-sm cursor-crosshair transition-all duration-300 ${stateClass}`}
      />
    );
  },
);

LedCell.displayName = 'LedCell';
