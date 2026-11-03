import { useState, useCallback, useRef } from 'react';

const COLS = 16;
const ROWS = 5;
const TOTAL_LEDS = COLS * ROWS; // 80 cells

export function useLedMatrix() {
  const [activeWhite, setActiveWhite] = useState<Set<number>>(new Set());
  const [activeRed, setActiveRed] = useState<Set<number>>(new Set());
  const [isVirusRunning, setIsVirusRunning] = useState<boolean>(false);

  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const virusIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Hover light trail (mượt và tự tắt sau 300ms)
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

  // Lấy các ô lân cận (4 hướng: Trên, Dưới, Trái, Phải)
  const getNeighbors = (idx: number): number[] => {
    const r = Math.floor(idx / COLS);
    const c = idx % COLS;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(idx - COLS); // Up
    if (r < ROWS - 1) neighbors.push(idx + COLS); // Down
    if (c > 0) neighbors.push(idx - 1); // Left
    if (c < COLS - 1) neighbors.push(idx + 1); // Right
    return neighbors;
  };

  // Click vào ô: Nếu đang rảnh thì kích hoạt lây lan Virus F0 từ đúng ô đó!
  const handleClick = useCallback((index: number) => {
    // Bắt đầu lây lan virus từ ô được click
    startVirusOutbreak(index);
  }, []);

  // Thuật toán lây lan Virus (Contagion Propagation) - Siêu nhẹ, 60fps cho máy yếu
  const startVirusOutbreak = useCallback((startIdx?: number) => {
    if (virusIntervalRef.current) {
      clearInterval(virusIntervalRef.current);
    }

    setIsVirusRunning(true);
    const origin = startIdx ?? Math.floor(Math.random() * TOTAL_LEDS);
    
    let infected = new Set<number>([origin]);
    let activeFrontier = [origin];
    const visited = new Set<number>([origin]);

    // Đánh dấu ô F0
    setActiveRed(new Set([origin]));

    virusIntervalRef.current = setInterval(() => {
      if (activeFrontier.length === 0 || visited.size >= TOTAL_LEDS) {
        if (virusIntervalRef.current) clearInterval(virusIntervalRef.current);
        setIsVirusRunning(false);
        return;
      }

      const nextFrontier: number[] = [];

      for (const curr of activeFrontier) {
        const neighbors = getNeighbors(curr);
        for (const n of neighbors) {
          if (!visited.has(n)) {
            // Xác suất lây lan 75% tạo đường lan ngẫu nhiên tự nhiên
            if (Math.random() < 0.75) {
              visited.add(n);
              infected.add(n);
              nextFrontier.push(n);
            }
          }
        }
      }

      // Cập nhật các ô đang lây lan
      setActiveRed(new Set(infected));
      activeFrontier = nextFrontier;

      // Hiệu ứng chớp sáng ở đầu ngọn sóng lây lan
      setActiveWhite(new Set(nextFrontier));
      setTimeout(() => setActiveWhite(new Set()), 120);

    }, 85); // 85ms mỗi bước lan -> cực kỳ mượt và tự nhiên
  }, []);

  // Nút Shockwave sóng quét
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
    if (virusIntervalRef.current) {
      clearInterval(virusIntervalRef.current);
      virusIntervalRef.current = null;
    }
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
    setActiveWhite(new Set());
    setActiveRed(new Set());
    setIsVirusRunning(false);
  }, []);

  return {
    totalLeds: TOTAL_LEDS,
    activeWhite,
    activeRed,
    isVirusRunning,
    handleHover,
    handleClick,
    startVirusOutbreak,
    triggerPulse,
    clear,
  };
}
