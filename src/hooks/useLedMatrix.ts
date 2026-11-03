import { useState, useCallback, useRef } from 'react';

const TOTAL_LEDS = 80;
const COLS = 16;

export function useLedMatrix() {
  const [activeWhite, setActiveWhite] = useState<Set<number>>(new Set());
  const [activeRed, setActiveRed] = useState<Set<number>>(new Set());
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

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
    }, 320);

    timersRef.current.set(index, timer);
  }, []);

  const handleClick = useCallback((index: number) => {
    setActiveRed((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  const triggerPulse = useCallback(() => {
    for (let c = 0; c < COLS; c++) {
      setTimeout(() => {
        const colIndices = [c, c + 16, c + 32, c + 48, c + 64];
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
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
    setActiveWhite(new Set());
    setActiveRed(new Set());
  }, []);

  return {
    totalLeds: TOTAL_LEDS,
    activeWhite,
    activeRed,
    handleHover,
    handleClick,
    triggerPulse,
    clear,
  };
}
