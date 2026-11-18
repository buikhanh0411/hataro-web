import { useCallback, useEffect, useState, type RefObject } from 'react';
import QRCode from 'qrcode';
import { getLogoMatrix } from '../../../data/logoMatrix';
import {
  CELL_SIZE,
  GRID_SIZE,
  type ConwayColors,
  type DisplayMode,
  type Particle,
  type RedirectTarget,
} from '../constants/conwayConstants';

interface UseQrRedirectParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  gridRef: RefObject<Uint8Array>;
  redirectTarget: RedirectTarget | null;
  displayMode: DisplayMode;
  setDisplayMode: (mode: DisplayMode) => void;
  onCancelRedirect: () => void;
  animateSwarm: (
    particles: Particle[],
    startColor: [number, number, number],
    endColor: [number, number, number],
    duration: number,
    onComplete: () => void,
  ) => () => void;
  colors: ConwayColors;
  activeAnimCancelRef: RefObject<(() => void) | null>;
}

export const useQrRedirect = ({
  canvasRef,
  gridRef,
  redirectTarget,
  displayMode,
  setDisplayMode,
  onCancelRedirect,
  animateSwarm,
  colors,
  activeAnimCancelRef,
}: UseQrRedirectParams) => {
  const [countdown, setCountdown] = useState<number>(10);

  const handleSmoothCancelRedirect = useCallback(() => {
    if (activeAnimCancelRef.current) {
      activeAnimCancelRef.current();
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      onCancelRedirect();
      return;
    }

    const SEED_COUNT = 1400;
    const targetPoints: { x: number; y: number }[] = [];
    for (let i = 0; i < SEED_COUNT; i++) {
      targetPoints.push({
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      });
    }

    const particles: Particle[] = targetPoints.map((target) => ({
      startX: Math.floor(Math.random() * GRID_SIZE),
      startY: Math.floor(Math.random() * GRID_SIZE),
      currentX: Math.floor(Math.random() * GRID_SIZE),
      currentY: Math.floor(Math.random() * GRID_SIZE),
      targetX: target.x,
      targetY: target.y,
    }));

    onCancelRedirect();
    setDisplayMode('transitioning');

    animateSwarm(particles, colors.avatarRgb, colors.conwayRgb, 550, () => {
      const newGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
      for (const p of targetPoints) {
        newGrid[p.y * GRID_SIZE + p.x] = 1;
      }
      gridRef.current = newGrid;
      setDisplayMode('conway');
    });
  }, [
    activeAnimCancelRef,
    animateSwarm,
    canvasRef,
    colors.avatarRgb,
    colors.conwayRgb,
    gridRef,
    onCancelRedirect,
    setDisplayMode,
  ]);

  useEffect(() => {
    if (!redirectTarget) {
      setCountdown(10);
      return;
    }

    if (activeAnimCancelRef.current) {
      activeAnimCancelRef.current();
    }

    setCountdown(10);

    const qrTargetUrl = redirectTarget.url.startsWith('http')
      ? redirectTarget.url
      : window.location.origin;

    const createOptimalQR = (url: string) => {
      for (const level of ['H', 'Q', 'M', 'L'] as const) {
        try {
          const qr = QRCode.create(url, { errorCorrectionLevel: level });
          if (qr.modules.size <= 29) {
            return qr;
          }
        } catch {
          // ignore
        }
      }
      return QRCode.create(url, { errorCorrectionLevel: 'L' });
    };

    const qrData = createOptimalQR(qrTargetUrl);
    const qrModuleCount = qrData.modules.size;
    const maxAvailableCells = GRID_SIZE - 6;
    const moduleScale = Math.max(2, Math.floor(maxAvailableCells / qrModuleCount));
    const totalQrCells = qrModuleCount * moduleScale;
    const offsetX = Math.max(0, Math.floor((GRID_SIZE - totalQrCells) / 2));
    const offsetY = Math.max(0, Math.floor((GRID_SIZE - totalQrCells) / 2));

    const qrTargetPoints: { x: number; y: number }[] = [];
    for (let qy = 0; qy < qrModuleCount; qy++) {
      for (let qx = 0; qx < qrModuleCount; qx++) {
        if (qrData.modules.get(qx, qy)) {
          for (let dy = 0; dy < moduleScale; dy++) {
            for (let dx = 0; dx < moduleScale; dx++) {
              qrTargetPoints.push({
                x: offsetX + qx * moduleScale + dx,
                y: offsetY + qy * moduleScale + dy,
              });
            }
          }
        }
      }
    }

    const currentPoints: { x: number; y: number }[] = [];
    if (displayMode === 'logo') {
      const matrix = getLogoMatrix();
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (matrix[y * GRID_SIZE + x] > 90) currentPoints.push({ x, y });
        }
      }
    } else {
      const grid = gridRef.current;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (grid[y * GRID_SIZE + x] === 1) currentPoints.push({ x, y });
        }
      }
    }

    const particles: Particle[] = qrTargetPoints.map((target, idx) => {
      let startX: number;
      let startY: number;

      if (idx < currentPoints.length) {
        startX = currentPoints[idx].x;
        startY = currentPoints[idx].y;
      } else {
        startX = Math.random() < 0.5 ? 0 : GRID_SIZE - 1;
        startY = Math.floor(Math.random() * GRID_SIZE);
      }

      return {
        startX,
        startY,
        currentX: startX,
        currentY: startY,
        targetX: target.x,
        targetY: target.y,
      };
    });

    const cancelAnim = animateSwarm(
      particles,
      colors.conwayRgb,
      colors.avatarRgb,
      700,
      () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = colors.canvasBg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = colors.avatarCell;
        for (const target of qrTargetPoints) {
          ctx.fillRect(
            target.x * CELL_SIZE + 0.5,
            target.y * CELL_SIZE + 0.5,
            CELL_SIZE - 1,
            CELL_SIZE - 1,
          );
        }
      },
    );

    const timerInterval = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timerInterval);
          if (redirectTarget.url && redirectTarget.url !== '#') {
            window.open(redirectTarget.url, '_blank');
          }
          handleSmoothCancelRedirect();
          return 0;
        }
        return c - 1;
      });
    }, 1000);

    return () => {
      cancelAnim();
      clearInterval(timerInterval);
    };
  }, [
    activeAnimCancelRef,
    animateSwarm,
    canvasRef,
    colors,
    displayMode,
    gridRef,
    handleSmoothCancelRedirect,
    redirectTarget,
  ]);

  return {
    countdown,
    handleSmoothCancelRedirect,
  };
};
