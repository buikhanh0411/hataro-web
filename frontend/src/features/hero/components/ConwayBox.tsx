import React, { useCallback, useRef, useState } from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import {
  CELL_SIZE,
  GRID_SIZE,
  type ConwayBoxProps,
  type DisplayMode,
} from '../constants/conwayConstants';
import { useConwaySimulation } from '../hooks/useConwaySimulation';
import { useQrRedirect } from '../hooks/useQrRedirect';
import { RedirectBanner } from './RedirectBanner';

export const ConwayBox: React.FC<ConwayBoxProps> = ({
  redirectTarget,
  onCancelRedirect,
  theme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(GRID_SIZE * GRID_SIZE));
  const [displayMode, setDisplayMode] = useState<DisplayMode>('conway');

  const isPointerDownRef = useRef(false);
  const hasDraggedRef = useRef(false);

  const paintAtPointer = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = Math.floor(((e.clientX - rect.left) / rect.width) * GRID_SIZE);
    const cy = Math.floor(((e.clientY - rect.top) / rect.height) * GRID_SIZE);
    const grid = gridRef.current;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (Math.random() < 0.8) {
          const gx = (cx + dx + GRID_SIZE) % GRID_SIZE;
          const gy = (cy + dy + GRID_SIZE) % GRID_SIZE;
          grid[gy * GRID_SIZE + gx] = 1;
        }
      }
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (redirectTarget || displayMode !== 'conway') return;
    isPointerDownRef.current = true;
    hasDraggedRef.current = false;
    paintAtPointer(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current || displayMode !== 'conway' || redirectTarget) return;
    hasDraggedRef.current = true;
    paintAtPointer(e);
  };

  const handlePointerUp = () => {
    isPointerDownRef.current = false;
  };

  const { colors, animateSwarm, handleToggleMode, activeAnimCancelRef } =
    useConwaySimulation({
      canvasRef,
      gridRef,
      theme,
      redirectTarget,
      displayMode,
      setDisplayMode,
    });

  const { countdown, handleSmoothCancelRedirect } = useQrRedirect({
    canvasRef,
    gridRef,
    redirectTarget,
    displayMode,
    setDisplayMode,
    onCancelRedirect,
    animateSwarm,
    colors,
    activeAnimCancelRef,
  });

  return (
    <div className="border border-[var(--border-main)] p-5 bg-[var(--bg-card)] backdrop-blur shadow-[var(--card-shadow)] flex flex-col items-center space-y-4 transition-colors">
      <div
        onClick={handleToggleMode}
        className="w-full text-center text-xs tracking-widest text-[var(--text-main)] font-mono select-none cursor-pointer hover:text-[var(--accent)] transition-colors"
        title="Bấm để chuyển đổi giữa Conway và Logo"
      >
        notthing
      </div>

      <div
        onClick={() => {
          if (hasDraggedRef.current) {
            hasDraggedRef.current = false;
            return;
          }
          handleToggleMode();
        }}
        className="relative border-2 border-[var(--border-main)] hover:border-[var(--accent)] p-1 bg-[var(--bg-subtle)] shadow-inner cursor-pointer transition-colors group"
        title="Click để chuyển đổi Conway / Logo, hoặc rê chuột để vẽ thêm tế bào sống"
      >
        <canvas
          ref={canvasRef}
          width={GRID_SIZE * CELL_SIZE}
          height={GRID_SIZE * CELL_SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-[280px] h-[280px] sm:w-[384px] sm:h-[384px] block touch-none cursor-crosshair"
        />

        {!redirectTarget && (
          <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 bg-[var(--bg-card)] border border-[var(--border-main)] text-[var(--text-muted)] pointer-events-none flex items-center gap-1 text-[10px] font-mono shadow-sm">
            {displayMode === 'logo' ? (
              <>
                <RefreshCw className="w-3 h-3 text-[var(--accent)]" />
                <span>Conway</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 text-[var(--accent)]" />
                <span>Logo</span>
              </>
            )}
          </div>
        )}
      </div>

      {redirectTarget && (
        <RedirectBanner
          url={redirectTarget.url}
          countdown={countdown}
          onCancel={handleSmoothCancelRedirect}
        />
      )}
    </div>
  );
};
