import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { getLogoMatrix } from '../../../data/logoMatrix';
import {
  ACORN,
  CELL_SIZE,
  GLIDER,
  GRID_SIZE,
  LWSS,
  R_PENTOMINO,
  spawnPattern,
  type ConwayColors,
  type DisplayMode,
  type Particle,
  type RedirectTarget,
} from '../constants/conwayConstants';

interface UseConwaySimulationParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  gridRef: RefObject<Uint8Array>;
  theme: 'dark' | 'light';
  redirectTarget: RedirectTarget | null;
  displayMode: DisplayMode;
  setDisplayMode: (mode: DisplayMode) => void;
}

export const useConwaySimulation = ({
  canvasRef,
  gridRef,
  theme,
  redirectTarget,
  displayMode,
  setDisplayMode,
}: UseConwaySimulationParams) => {
  const isRunningRef = useRef<boolean>(true);
  const isAnimatingRef = useRef<boolean>(false);
  const activeAnimCancelRef = useRef<(() => void) | null>(null);

  const colors = useMemo<ConwayColors>(() => {
    const isDark = theme === 'dark';
    return {
      canvasBg: isDark ? '#121921' : '#f8fafc',
      conwayCell: isDark ? '#39a0ed' : '#0969da',
      avatarCell: isDark ? '#ffffff' : '#0f172a',
      avatarDimCell: isDark ? '#e4ecf2' : '#334155',
      conwayRgb: (isDark ? [57, 160, 237] : [9, 105, 218]) as [number, number, number],
      avatarRgb: (isDark ? [255, 255, 255] : [15, 23, 42]) as [number, number, number],
    };
  }, [theme]);

  const seedRandom = useCallback(() => {
    const grid = gridRef.current;
    for (let i = 0; i < grid.length; i++) {
      grid[i] = Math.random() < 0.18 ? 1 : 0;
    }
  }, [gridRef]);

  const drawConway = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = colors.canvasBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = colors.conwayCell;
    const grid = gridRef.current;

    for (let y = 0; y < GRID_SIZE; y++) {
      const yPos = y * CELL_SIZE + 0.5;
      const rowOffset = y * GRID_SIZE;
      for (let x = 0; x < GRID_SIZE; x++) {
        if (grid[rowOffset + x] === 1) {
          ctx.fillRect(x * CELL_SIZE + 0.5, yPos, CELL_SIZE - 1, CELL_SIZE - 1);
        }
      }
    }
  }, [canvasRef, colors, gridRef]);

  const drawLogoGrid = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = colors.canvasBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const matrix = getLogoMatrix();

    for (let y = 0; y < GRID_SIZE; y++) {
      const yPos = y * CELL_SIZE + 0.5;
      const rowOffset = y * GRID_SIZE;
      for (let x = 0; x < GRID_SIZE; x++) {
        const val = matrix[rowOffset + x];
        if (val > 25) {
          if (val > 150) {
            ctx.fillStyle = colors.avatarCell;
          } else if (val > 80) {
            ctx.fillStyle = colors.avatarDimCell;
          } else {
            const alpha = (val / 150).toFixed(2);
            ctx.fillStyle =
              theme === 'dark'
                ? `rgba(255, 255, 255, ${alpha})`
                : `rgba(15, 23, 42, ${alpha})`;
          }
          ctx.fillRect(x * CELL_SIZE + 0.5, yPos, CELL_SIZE - 1, CELL_SIZE - 1);
        }
      }
    }
  }, [canvasRef, colors, theme]);

  useEffect(() => {
    if (displayMode === 'conway') {
      drawConway();
    } else if (displayMode === 'logo') {
      drawLogoGrid();
    }
  }, [theme, displayMode, drawConway, drawLogoGrid]);

  const animateSwarm = useCallback(
    (
      particles: Particle[],
      startColor: [number, number, number],
      endColor: [number, number, number],
      duration: number,
      onComplete: () => void,
    ) => {
      let startTime: number | null = null;
      let animId: number;
      isAnimatingRef.current = true;

      const canvas = canvasRef.current;
      if (!canvas) return () => {};
      const ctx = canvas.getContext('2d');
      if (!ctx) return () => {};

      const step = (timestamp: number) => {
        if (!startTime) startTime = timestamp;
        const elapsed = timestamp - startTime;
        const progress = Math.min(1, elapsed / duration);
        const ease = 1 - Math.pow(1 - progress, 3);

        ctx.fillStyle = colors.canvasBg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const r = Math.round(startColor[0] + (endColor[0] - startColor[0]) * ease);
        const g = Math.round(startColor[1] + (endColor[1] - startColor[1]) * ease);
        const b = Math.round(startColor[2] + (endColor[2] - startColor[2]) * ease);
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.currentX = p.startX + (p.targetX - p.startX) * ease;
          p.currentY = p.startY + (p.targetY - p.startY) * ease;

          const drawX = Math.round(p.currentX);
          const drawY = Math.round(p.currentY);

          ctx.fillRect(
            drawX * CELL_SIZE + 0.5,
            drawY * CELL_SIZE + 0.5,
            CELL_SIZE - 1,
            CELL_SIZE - 1,
          );
        }

        if (progress < 1) {
          animId = requestAnimationFrame(step);
        } else {
          isAnimatingRef.current = false;
          activeAnimCancelRef.current = null;
          onComplete();
        }
      };

      animId = requestAnimationFrame(step);
      const cancel = () => {
        cancelAnimationFrame(animId);
        isAnimatingRef.current = false;
      };
      activeAnimCancelRef.current = cancel;
      return cancel;
    },
    [canvasRef, colors],
  );

  useEffect(() => {
    if (redirectTarget || displayMode !== 'conway') return;

    isRunningRef.current = true;
    let animationFrameId: number;
    let lastTick = performance.now();
    const TICK_INTERVAL = 85;

    const hashHistory: number[] = [];
    let loopRepeatCount = 0;
    let ticksSinceCosmicBurst = 0;

    const countNeighbors = (grid: Uint8Array, x: number, y: number): number => {
      let count = 0;
      for (const dy of [-1, 0, 1]) {
        for (const dx of [-1, 0, 1]) {
          if (dx === 0 && dy === 0) continue;
          const nx = (x + dx + GRID_SIZE) % GRID_SIZE;
          const ny = (y + dy + GRID_SIZE) % GRID_SIZE;
          count += grid[ny * GRID_SIZE + nx];
        }
      }
      return count;
    };

    const loop = (now: number) => {
      if (isRunningRef.current && now - lastTick >= TICK_INTERVAL) {
        lastTick = now;

        const currentGrid = gridRef.current;
        const nextGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
        let totalAlive = 0;
        let stateHash = 0;

        for (let y = 0; y < GRID_SIZE; y++) {
          const rowOffset = y * GRID_SIZE;
          for (let x = 0; x < GRID_SIZE; x++) {
            const idx = rowOffset + x;
            const neighbors = countNeighbors(currentGrid, x, y);
            const isAlive = currentGrid[idx] === 1;

            if (isAlive && (neighbors === 2 || neighbors === 3)) {
              nextGrid[idx] = 1;
              totalAlive++;
              stateHash = (stateHash * 31 + idx) | 0;
            } else if (!isAlive && neighbors === 3) {
              nextGrid[idx] = 1;
              totalAlive++;
              stateHash = (stateHash * 31 + idx) | 0;
            }
          }
        }

        hashHistory.push(stateHash);
        if (hashHistory.length > 32) hashHistory.shift();

        const hLen = hashHistory.length;
        const isOscillating =
          hLen >= 8 &&
          (hashHistory[hLen - 1] === hashHistory[hLen - 2] ||
            hashHistory[hLen - 1] === hashHistory[hLen - 3] ||
            hashHistory[hLen - 1] === hashHistory[hLen - 4] ||
            hashHistory[hLen - 1] === hashHistory[hLen - 5]);

        if (isOscillating) {
          loopRepeatCount++;
        } else {
          loopRepeatCount = Math.max(0, loopRepeatCount - 1);
        }

        ticksSinceCosmicBurst++;

        const isStuckInLoop = loopRepeatCount >= 14;
        const isDepleted = totalAlive < 90;
        const isPeriodicWave = ticksSinceCosmicBurst >= 130;

        if (isStuckInLoop || isDepleted || isPeriodicWave) {
          const rx = Math.floor(Math.random() * (GRID_SIZE - 16)) + 8;
          const ry = Math.floor(Math.random() * (GRID_SIZE - 16)) + 8;

          const seedChoice = Math.floor(Math.random() * 4);
          if (seedChoice === 0) {
            spawnPattern(nextGrid, R_PENTOMINO, rx, ry);
          } else if (seedChoice === 1) {
            spawnPattern(nextGrid, ACORN, rx, ry);
          } else if (seedChoice === 2) {
            spawnPattern(nextGrid, GLIDER, rx, ry);
          } else {
            spawnPattern(nextGrid, LWSS, rx, ry);
          }

          if (isDepleted) {
            for (let i = 0; i < 70; i++) {
              const cx = Math.floor(Math.random() * GRID_SIZE);
              const cy = Math.floor(Math.random() * GRID_SIZE);
              nextGrid[cy * GRID_SIZE + cx] = 1;
            }
          }

          loopRepeatCount = 0;
          ticksSinceCosmicBurst = 0;
        }

        gridRef.current = nextGrid;
        drawConway();
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    drawConway();
    animationFrameId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animationFrameId);
  }, [redirectTarget, displayMode, drawConway, gridRef]);

  useEffect(() => {
    seedRandom();
  }, [seedRandom]);

  const handleToggleMode = () => {
    if (redirectTarget || isAnimatingRef.current) return;

    if (displayMode === 'conway') {
      const matrix = getLogoMatrix();
      const targetPoints: { x: number; y: number }[] = [];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (matrix[y * GRID_SIZE + x] > 90) {
            targetPoints.push({ x, y });
          }
        }
      }

      const currentAlivePoints: { x: number; y: number }[] = [];
      const grid = gridRef.current;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (grid[y * GRID_SIZE + x] === 1) {
            currentAlivePoints.push({ x, y });
          }
        }
      }

      const particles: Particle[] = targetPoints.map((target, idx) => {
        let startX: number;
        let startY: number;
        if (idx < currentAlivePoints.length) {
          startX = currentAlivePoints[idx].x;
          startY = currentAlivePoints[idx].y;
        } else {
          startX = Math.floor(Math.random() * GRID_SIZE);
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

      setDisplayMode('transitioning');
      animateSwarm(particles, colors.conwayRgb, colors.avatarRgb, 550, () => {
        setDisplayMode('logo');
        drawLogoGrid();
      });
    } else if (displayMode === 'logo') {
      const matrix = getLogoMatrix();
      const startPoints: { x: number; y: number }[] = [];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (matrix[y * GRID_SIZE + x] > 90) {
            startPoints.push({ x, y });
          }
        }
      }

      const SEED_COUNT = Math.min(startPoints.length, 1400);
      const targetPoints: { x: number; y: number }[] = [];
      for (let i = 0; i < SEED_COUNT; i++) {
        targetPoints.push({
          x: Math.floor(Math.random() * GRID_SIZE),
          y: Math.floor(Math.random() * GRID_SIZE),
        });
      }

      const particles: Particle[] = targetPoints.map((target, idx) => {
        const start = startPoints[idx % startPoints.length];
        return {
          startX: start.x,
          startY: start.y,
          currentX: start.x,
          currentY: start.y,
          targetX: target.x,
          targetY: target.y,
        };
      });

      setDisplayMode('transitioning');
      animateSwarm(particles, colors.avatarRgb, colors.conwayRgb, 550, () => {
        const newGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
        for (const p of targetPoints) {
          newGrid[p.y * GRID_SIZE + p.x] = 1;
        }
        gridRef.current = newGrid;
        setDisplayMode('conway');
      });
    }
  };

  return {
    colors,
    animateSwarm,
    handleToggleMode,
    activeAnimCancelRef,
  };
};
