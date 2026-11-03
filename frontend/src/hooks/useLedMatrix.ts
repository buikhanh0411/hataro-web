import { useState, useCallback, useRef } from 'react';

const COLS = 16;
const ROWS = 5;
const TOTAL_LEDS = COLS * ROWS; // 80 cells

export function useLedMatrix() {
  const [activeWhite, setActiveWhite] = useState<Set<number>>(new Set());
  const [activeRed, setActiveRed] = useState<Set<number>>(new Set());
  const [activeMode, setActiveMode] = useState<'idle' | 'virus' | 'conway'>('idle');

  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const loopIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Hover light trail
  const handleHover = useCallback((index: number) => {
    setActiveWhite((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });

    const existing = timersRef.current.get(index);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      setActiveWhite((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
      timersRef.current.delete(index);
    }, 280);

    timersRef.current.set(index, timer);
  }, []);

  // Lấy 8 ô lân cận (Moore neighborhood) cho Conway's Game of Life (với toroidal wrap)
  const getConwayNeighbors = (idx: number): number[] => {
    const r = Math.floor(idx / COLS);
    const c = idx % COLS;
    const neighbors: number[] = [];

    for (let dr of [-1, 0, 1]) {
      for (let dc of [-1, 0, 1]) {
        if (dr === 0 && dc === 0) continue;
        const nr = (r + dr + ROWS) % ROWS;
        const nc = (c + dc + COLS) % COLS;
        neighbors.push(nr * COLS + nc);
      }
    }
    return neighbors;
  };

  // Lấy 4 ô lân cận cho Virus
  const getVirusNeighbors = (idx: number): number[] => {
    const r = Math.floor(idx / COLS);
    const c = idx % COLS;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(idx - COLS);
    if (r < ROWS - 1) neighbors.push(idx + COLS);
    if (c > 0) neighbors.push(idx - 1);
    if (c < COLS - 1) neighbors.push(idx + 1);
    return neighbors;
  };

  // Dọn dẹp các vòng lặp đang chạy
  const stopLoop = () => {
    if (loopIntervalRef.current) {
      clearInterval(loopIntervalRef.current);
      loopIntervalRef.current = null;
    }
  };

  // 1. CONWAY'S GAME OF LIFE (Trò chơi cuộc sống của Conway)
  const startConwayLife = useCallback(() => {
    stopLoop();
    setActiveMode('conway');

    // Gieo mầm sự sống ngẫu nhiên (hoặc nếu chưa có tế bào nào)
    let currentCells = new Set<number>();
    for (let i = 0; i < TOTAL_LEDS; i++) {
      if (Math.random() < 0.35) {
        currentCells.add(i);
      }
    }
    setActiveRed(new Set(currentCells));

    // Vòng lặp tiến hóa từng thế hệ (160ms/generation - mượt mà, không giật lag)
    loopIntervalRef.current = setInterval(() => {
      const nextGen = new Set<number>();

      for (let i = 0; i < TOTAL_LEDS; i++) {
        const neighbors = getConwayNeighbors(i);
        const aliveNeighbors = neighbors.filter((n) => currentCells.has(n)).length;
        const isAlive = currentCells.has(i);

        // Quy luật của Conway:
        // 1. Tế bào sống có 2 hoặc 3 hàng xóm sống -> Tiếp tục sống
        // 2. Tế bào chết có đúng 3 hàng xóm sống -> Tái sinh sự sống mới
        if (isAlive && (aliveNeighbors === 2 || aliveNeighbors === 3)) {
          nextGen.add(i);
        } else if (!isAlive && aliveNeighbors === 3) {
          nextGen.add(i);
        }
      }

      // Nếu tất cả tế bào chết hoặc đứng yên, tự động tái gieo mầm
      if (nextGen.size === 0 || nextGen.size === currentCells.size) {
        for (let i = 0; i < TOTAL_LEDS; i++) {
          if (Math.random() < 0.3) nextGen.add(i);
        }
      }

      currentCells = nextGen;
      setActiveRed(new Set(currentCells));
    }, 160);
  }, []);

  // 2. VIRUS OUTBREAK
  const startVirusOutbreak = useCallback((startIdx?: number) => {
    stopLoop();
    setActiveMode('virus');

    const origin = startIdx ?? Math.floor(Math.random() * TOTAL_LEDS);
    let infected = new Set<number>([origin]);
    let activeFrontier = [origin];
    const visited = new Set<number>([origin]);

    setActiveRed(new Set([origin]));

    loopIntervalRef.current = setInterval(() => {
      if (activeFrontier.length === 0 || visited.size >= TOTAL_LEDS) {
        stopLoop();
        setActiveMode('idle');
        return;
      }

      const nextFrontier: number[] = [];

      for (const curr of activeFrontier) {
        const neighbors = getVirusNeighbors(curr);
        for (const n of neighbors) {
          if (!visited.has(n)) {
            if (Math.random() < 0.75) {
              visited.add(n);
              infected.add(n);
              nextFrontier.push(n);
            }
          }
        }
      }

      setActiveRed(new Set(infected));
      activeFrontier = nextFrontier;

      setActiveWhite(new Set(nextFrontier));
      setTimeout(() => setActiveWhite(new Set()), 100);
    }, 85);
  }, []);

  // Click vào ô: Bật/tắt tế bào hoặc làm F0
  const handleClick = useCallback((index: number) => {
    if (activeMode === 'conway') {
      setActiveRed((prev) => {
        const next = new Set(prev);
        if (next.has(index)) next.delete(index);
        else next.add(index);
        return next;
      });
    } else {
      startVirusOutbreak(index);
    }
  }, [activeMode, startVirusOutbreak]);

  // Nút Pulse
  const triggerPulse = useCallback(() => {
    for (let c = 0; c < COLS; c++) {
      setTimeout(() => {
        const colIndices = Array.from({ length: ROWS }, (_, r) => c + r * COLS);
        setActiveWhite((prev) => {
          const next = new Set(prev);
          colIndices.forEach((idx) => next.add(idx));
          return next;
        });

        setTimeout(() => {
          setActiveWhite((prev) => {
            const next = new Set(prev);
            colIndices.forEach((idx) => next.delete(idx));
            return next;
          });
        }, 180);
      }, c * 20);
    }
  }, []);

  const clear = useCallback(() => {
    stopLoop();
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
    setActiveWhite(new Set());
    setActiveRed(new Set());
    setActiveMode('idle');
  }, []);

  return {
    totalLeds: TOTAL_LEDS,
    activeWhite,
    activeRed,
    activeMode,
    handleHover,
    handleClick,
    startConwayLife,
    startVirusOutbreak,
    triggerPulse,
    clear,
  };
}
