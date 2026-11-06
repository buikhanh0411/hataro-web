import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import QRCode from 'qrcode';
import { ExternalLink, X, Sparkles, RefreshCw } from 'lucide-react';
import { getLogoMatrix, LOGO_GRID_SIZE } from '../../data/logoMatrix';

const GRID_SIZE = LOGO_GRID_SIZE; // 96 x 96 (9,216 pixel cells)
const CELL_SIZE = 4; // 384px x 384px canvas internal resolution

interface Particle {
  currentX: number;
  currentY: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

interface RedirectTarget {
  name: string;
  url: string;
}

interface ConwayBoxProps {
  redirectTarget: RedirectTarget | null;
  onCancelRedirect: () => void;
  theme: 'dark' | 'light';
}

type DisplayMode = 'conway' | 'logo' | 'transitioning';

export const ConwayBox: React.FC<ConwayBoxProps> = ({
  redirectTarget,
  onCancelRedirect,
  theme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(GRID_SIZE * GRID_SIZE));
  const isRunningRef = useRef<boolean>(true);
  const isAnimatingRef = useRef<boolean>(false);
  const activeAnimCancelRef = useRef<(() => void) | null>(null);

  const [displayMode, setDisplayMode] = useState<DisplayMode>('conway');
  const [countdown, setCountdown] = useState<number>(10);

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

  // Bảng màu thích ứng theo Theme Sáng / Tối
  const colors = useMemo(() => {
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

  // Khởi tạo hạt mầm ngẫu nhiên cho Conway
  const seedRandom = useCallback(() => {
    const grid = gridRef.current;
    for (let i = 0; i < grid.length; i++) {
      grid[i] = Math.random() < 0.18 ? 1 : 0;
    }
  }, []);

  // Vẽ Game of Life bằng các ô pixel vuông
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
  }, [colors]);

  // Vẽ Logo của Hataro bằng CHÍNH CÁC Ô PIXEL VUÔNG của Conway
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
            ctx.fillStyle = theme === 'dark'
              ? `rgba(255, 255, 255, ${alpha})`
              : `rgba(15, 23, 42, ${alpha})`;
          }
          ctx.fillRect(x * CELL_SIZE + 0.5, yPos, CELL_SIZE - 1, CELL_SIZE - 1);
        }
      }
    }
  }, [colors, theme]);

  // Redraw canvas khi theme thay đổi
  useEffect(() => {
    if (displayMode === 'conway') {
      drawConway();
    } else if (displayMode === 'logo') {
      drawLogoGrid();
    }
  }, [theme, displayMode, drawConway, drawLogoGrid]);

  // Hàm tạo hiệu ứng chuyển động hạt mượt mà (chuyển đổi vị trí và màu sắc)
  const animateSwarm = useCallback((
    particles: Particle[],
    startColor: [number, number, number],
    endColor: [number, number, number],
    duration: number,
    onComplete: () => void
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
      // Easing cubic out: bay nhanh ở đầu và giảm tốc êm ái khi đáp xuống đích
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
          CELL_SIZE - 1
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
  }, [colors]);

// Các mô hình thực thể Conway huyền thoại có khả năng sinh sôi bùng nổ, phá vỡ vòng lặp vô tận
const R_PENTOMINO = [
  [1, 0], [2, 0],
  [0, 1], [1, 1],
  [1, 2],
]; // Methuselah sống hơn 1.100 thế hệ không ngừng biến hình

const ACORN = [
  [1, 0],
  [3, 1],
  [0, 2], [1, 2], [4, 2], [5, 2], [6, 2],
]; // Methuselah sống 5.206 thế hệ và bắn ra 13 phi thuyền Glider

const GLIDER = [
  [1, 0],
  [2, 1],
  [0, 2], [1, 2], [2, 2],
]; // Phi thuyền lướt bay chéo màn hình

const LWSS = [
  [0, 0], [3, 0],
  [4, 1],
  [0, 2], [4, 2],
  [1, 3], [2, 3], [3, 3], [4, 3],
]; // Phi thuyền không gian bay ngang tốc độ cao

const spawnPattern = (grid: Uint8Array, pattern: number[][], startX: number, startY: number) => {
  for (let i = 0; i < pattern.length; i++) {
    const px = (startX + pattern[i][0] + GRID_SIZE) % GRID_SIZE;
    const py = (startY + pattern[i][1] + GRID_SIZE) % GRID_SIZE;
    grid[py * GRID_SIZE + px] = 1;
  }
};

  // 1. VÒNG LẶP CONWAY GAME OF LIFE VĨNH CỬU KHÔNG BỊ LẶP (Chạy khi ở mode conway và không có chuyển hướng / animation)
  useEffect(() => {
    if (redirectTarget || displayMode !== 'conway') return;

    isRunningRef.current = true;
    let animationFrameId: number;
    let lastTick = performance.now();
    const TICK_INTERVAL = 85; // ~12 fps nhịp nhàng

    // Hệ thống theo dõi chu kỳ lặp để chống nhàm chán (Anti-Oscillator Loop Breaker)
    const hashHistory: number[] = [];
    let loopRepeatCount = 0;
    let ticksSinceCosmicBurst = 0;

    const countNeighbors = (grid: Uint8Array, x: number, y: number): number => {
      let count = 0;
      for (let dy of [-1, 0, 1]) {
        for (let dx of [-1, 0, 1]) {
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
        let changes = 0;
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
              changes++;
              stateHash = (stateHash * 31 + idx) | 0;
            }
          }
        }

        // Ghi lại lịch sử hash của các khung hình gần nhất
        hashHistory.push(stateHash);
        if (hashHistory.length > 32) hashHistory.shift();

        // Kiểm tra xem có bị kẹt vào vòng lặp chu kỳ 1, 2 (Blinker), 3 (Pulsar) hoặc 4 khung hình không
        const hLen = hashHistory.length;
        const isOscillating =
          hLen >= 8 &&
          (hashHistory[hLen - 1] === hashHistory[hLen - 2] || // Tĩnh (chu kỳ 1)
           hashHistory[hLen - 1] === hashHistory[hLen - 3] || // Đảo 2 nhịp (Blinker)
           hashHistory[hLen - 1] === hashHistory[hLen - 4] || // Đảo 3 nhịp (Pulsar)
           hashHistory[hLen - 1] === hashHistory[hLen - 5]);   // Đảo 4 nhịp

        if (isOscillating) {
          loopRepeatCount++;
        } else {
          loopRepeatCount = Math.max(0, loopRepeatCount - 1);
        }

        ticksSinceCosmicBurst++;

        // PHÁ VỠ VÒNG LẶP & TẠO SỰ SỐNG MỚI BẤT TẬN:
        // 1. Nếu bị lặp chu kỳ > 14 ticks (~1.2 giây)
        // 2. Hoặc số lượng tế bào chết dần < 90
        // 3. Hoặc định kỳ mỗi ~130 ticks (~11 giây) bắn tia vũ trụ mang mầm sống mới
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

          // Bổ sung thêm chùm phân tử nếu quần thể quá thưa thớt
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
  }, [redirectTarget, displayMode, drawConway]);

  // Khởi tạo ban đầu cho Conway
  useEffect(() => {
    seedRandom();
  }, [seedRandom]);

  // 2. CHUYỂN ĐỔI QUA LẠI GIỮA CONWAY VÀ LOGO (HOÀN TOÀN MƯỢT MÀ)
  const handleToggleMode = () => {
    if (redirectTarget || isAnimatingRef.current) return;

    if (displayMode === 'conway') {
      // === CHUYỂN TỪ CONWAY SANG LOGO ===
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
      animateSwarm(
        particles,
        colors.conwayRgb,
        colors.avatarRgb,
        550,
        () => {
          setDisplayMode('logo');
          drawLogoGrid();
        }
      );

    } else if (displayMode === 'logo') {
      // === CHUYỂN TỪ LOGO VỀ CONWAY ===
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
      animateSwarm(
        particles,
        colors.avatarRgb,
        colors.conwayRgb,
        550,
        () => {
          const newGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
          for (const p of targetPoints) {
            newGrid[p.y * GRID_SIZE + p.x] = 1;
          }
          gridRef.current = newGrid;
          setDisplayMode('conway');
        }
      );
    }
  };

  // 3. HIỆU ỨNG TỤ HẠT THÀNH MÃ QR VÀ ĐẾM NGƯỢC 10 GIÂY KHI BẤM SẢN PHẨM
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
    const maxAvailableCells = GRID_SIZE - 6; // 90 ô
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
            CELL_SIZE - 1
          );
        }
      }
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
  }, [redirectTarget, displayMode, animateSwarm, colors]);

  // Hủy chuyển hướng mượt mà: bay phân tán các hạt QR về lại Conway
  const handleSmoothCancelRedirect = () => {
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

    const particles: Particle[] = targetPoints.map((target) => {
      return {
        startX: Math.floor(Math.random() * GRID_SIZE),
        startY: Math.floor(Math.random() * GRID_SIZE),
        currentX: Math.floor(Math.random() * GRID_SIZE),
        currentY: Math.floor(Math.random() * GRID_SIZE),
        targetX: target.x,
        targetY: target.y,
      };
    });

    onCancelRedirect();
    setDisplayMode('transitioning');

    animateSwarm(
      particles,
      colors.avatarRgb,
      colors.conwayRgb,
      550,
      () => {
        const newGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
        for (const p of targetPoints) {
          newGrid[p.y * GRID_SIZE + p.x] = 1;
        }
        gridRef.current = newGrid;
        setDisplayMode('conway');
      }
    );
  };

  return (
    <div className="border border-[var(--border-main)] rounded-2xl p-5 bg-[var(--bg-card)] backdrop-blur shadow-[var(--card-shadow)] flex flex-col items-center space-y-4 transition-colors">
      
      {/* Chỉ để chữ "notthing :))" trên đầu theo đúng yêu cầu */}
      <div
        onClick={handleToggleMode}
        className="w-full text-center text-xs tracking-widest text-[var(--text-main)] font-mono select-none cursor-pointer hover:text-[var(--accent)] transition-colors"
        title="Bấm để chuyển đổi giữa Conway và Logo"
      >
        notthing :))
      </div>

      {/* HỘP VUÔNG PIXEL MATRIX: Dùng chung 1 Canvas với 96x96 = 9,216 ô pixel */}
      <div
        onClick={() => {
          if (hasDraggedRef.current) {
            hasDraggedRef.current = false;
            return;
          }
          handleToggleMode();
        }}
        className="relative rounded-xl border-2 border-[var(--border-main)] hover:border-[var(--accent)] p-1 bg-[var(--bg-subtle)] shadow-inner cursor-pointer transition-colors group"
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
          className="w-[280px] h-[280px] sm:w-[384px] sm:h-[384px] rounded-lg block touch-none cursor-crosshair"
        />

        {/* Nút chỉ báo tinh tế ở góc khi hover */}
        {!redirectTarget && (
          <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-main)] text-[var(--text-muted)] pointer-events-none flex items-center gap-1 text-[10px] font-mono shadow-sm">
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

      {/* THÔNG BÁO CHUYỂN HƯỚNG 10 GIÂY VÀ HIỆN LINK KHI USER BẤM SẢN PHẨM */}
      {redirectTarget && (
        <div className="w-full p-3.5 rounded-xl border border-[var(--accent)]/50 bg-[var(--bg-main)] text-xs space-y-2 animate-fade-in font-mono shadow-sm">
          <div className="flex justify-between items-center text-[var(--text-heading)] font-bold">
            <span className="flex items-center gap-1.5 text-[var(--accent)]">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping" />
              Đang chuyển hướng sau {countdown} giây...
            </span>
            <button
              onClick={handleSmoothCancelRedirect}
              type="button"
              className="p-1 rounded hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-heading)] transition-colors cursor-pointer"
              title="Hủy chuyển hướng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-[var(--text-main)] truncate flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">REDIRECT:</span>
            <a
              href={redirectTarget.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent)] underline hover:text-[var(--text-heading)] flex items-center gap-1 truncate font-medium"
            >
              {redirectTarget.url}
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>
      )}

    </div>
  );
};
