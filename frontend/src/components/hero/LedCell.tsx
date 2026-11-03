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
    let stateClass = 'bg-[#202b38] border border-[#2e3b48]/60';
    let shadowStyle: React.CSSProperties = {};

    if (isRed) {
      stateClass = 'bg-red-500 border border-red-400';
      shadowStyle = {
        boxShadow: '0 0 10px #ef4444, 0 0 20px rgba(239, 68, 68, 0.7)',
      };
    } else if (isWhite) {
      stateClass = 'bg-white border border-white';
      shadowStyle = {
        boxShadow: '0 0 10px #ffffff, 0 0 18px rgba(255, 255, 255, 0.8)',
      };
    }

    return (
      <div
        onMouseEnter={() => onHover(index)}
        onMouseDown={() => onClick(index)}
        style={shadowStyle}
        className={`w-full h-3 rounded-sm cursor-crosshair transition-all duration-200 ${stateClass}`}
      />
    );
  },
);

LedCell.displayName = 'LedCell';
