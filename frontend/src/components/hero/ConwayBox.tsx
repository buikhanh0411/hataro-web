import React, { useRef, useEffect, useState, useCallback } from 'react';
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
}

type DisplayMode = 'conway' | 'logo' | 'transitioning';

export const ConwayBox: React.FC<ConwayBoxProps> = ({
  redirectTarget,
  onCancelRedirect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(GRID_SIZE * GRID_SIZE));
  const isRunningRef = useRef<boolean>(true);
  const isAnimatingRef = useRef<boolean>(false);
  const activeAnimCancelRef = useRef<(() => void) | null>(null);

  const [displayMode, setDisplayMode] = useState<DisplayMode>('conway');
  const [countdown, setCountdown] = useState<number>(10);

  // Khởi tạo hạt mầm ngẫu nhiên cho Conway
  const seedRandom = useCallback(() => {
    const grid = gridRef.current;
    for (let i = 0; i < grid.length; i++) {
      grid[i] = Math.random() < 0.18 ? 1 : 0;
    }
  }, []);

  // Vẽ Game of Life bằng các ô pixel vuông (3px ô + 1px viền rãnh)
  const drawConway = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#121921';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#39a0ed';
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
  }, []);

  // Vẽ Logo của Hataro bằng CHÍNH CÁC Ô PIXEL VUÔNG của Conway với màu TRẮNG SÁNG
  const drawLogoGrid = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#121921';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const matrix = getLogoMatrix();

    for (let y = 0; y < GRID_SIZE; y++) {
      const yPos = y * CELL_SIZE + 0.5;
      const rowOffset = y * GRID_SIZE;
      for (let x = 0; x < GRID_SIZE; x++) {
        const val = matrix[rowOffset + x];
        if (val > 25) {
          if (val > 150) {
            ctx.fillStyle = '#ffffff'; // Nét chính màu trắng sáng tuyệt đối
          } else if (val > 80) {
            ctx.fillStyle = '#e4ecf2'; // Nét cận chính màu trắng bạc
          } else {
            const alpha = (val / 150).toFixed(2);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`; // Nét viền mờ màu trắng
          }
          ctx.fillRect(x * CELL_SIZE + 0.5, yPos, CELL_SIZE - 1, CELL_SIZE - 1);
        }
      }
    }
  }, []);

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

      ctx.fillStyle = '#121921';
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
  }, []);

  // 1. VÒNG LẶP CONWAY GAME OF LIFE (Chạy khi ở mode conway và không có chuyển hướng / animation)
  useEffect(() => {
    if (redirectTarget || displayMode !== 'conway') return;

    isRunningRef.current = true;
    let animationFrameId: number;
    let lastTick = performance.now();
    const TICK_INTERVAL = 90; // 11 fps mượt mà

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

        for (let y = 0; y < GRID_SIZE; y++) {
          const rowOffset = y * GRID_SIZE;
          for (let x = 0; x < GRID_SIZE; x++) {
            const idx = rowOffset + x;
            const neighbors = countNeighbors(currentGrid, x, y);
            const isAlive = currentGrid[idx] === 1;

            if (isAlive && (neighbors === 2 || neighbors === 3)) {
              nextGrid[idx] = 1;
              totalAlive++;
            } else if (!isAlive && neighbors === 3) {
              nextGrid[idx] = 1;
              totalAlive++;
              changes++;
            }
          }
        }

        // Tự động gieo thêm mầm sống nếu bị thoái hoá
        if (totalAlive < 80 || changes === 0) {
          for (let i = 0; i < 150; i++) {
            const rx = Math.floor(Math.random() * GRID_SIZE);
            const ry = Math.floor(Math.random() * GRID_SIZE);
            nextGrid[ry * GRID_SIZE + rx] = 1;
          }
        }

        gridRef.current = nextGrid;
        drawConway();
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    // Vẽ ngay frame đầu tiên
    drawConway();
    animationFrameId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animationFrameId);
  }, [redirectTarget, displayMode, drawConway]);

  // Khởi tạo ban đầu cho Conway
  useEffect(() => {
    seedRandom();
  }, [seedRandom]);

  // 2. CHUYỂN ĐỔI QUA LẠI GIỮA CONWAY VÀ LOGO (HOÀN TOÀN MƯỢT MÀ, KHÔNG BỊ GIẬT)
  const handleToggleMode = () => {
    if (redirectTarget || isAnimatingRef.current) return;

    if (displayMode === 'conway') {
      // === CHUYỂN TỪ CONWAY SANG LOGO ===
      // Các hạt xanh của Conway bay tụ lại thành logo trắng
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
        [57, 160, 237], // Xanh Conway
        [255, 255, 255], // Trắng Avatar
        550,
        () => {
          setDisplayMode('logo');
          drawLogoGrid();
        }
      );

    } else if (displayMode === 'logo') {
      // === CHUYỂN TỪ LOGO VỀ CONWAY (MƯỢT MÀ, KHÔNG BỊ GIẬT) ===
      // Các hạt trắng của Avatar bay phân tán thành các mầm sống xanh
      const matrix = getLogoMatrix();
      const startPoints: { x: number; y: number }[] = [];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (matrix[y * GRID_SIZE + x] > 90) {
            startPoints.push({ x, y });
          }
        }
      }

      // Tạo các điểm đích ngẫu nhiên trên toàn màn hình làm hạt giống cho Conway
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
        [255, 255, 255], // Trắng Avatar
        [57, 160, 237], // Xanh Conway
        550,
        () => {
          // Khi các hạt đã bay tới vị trí mới, điền chúng vào grid Conway để tiếp tục sự sống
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

    // Tối ưu hóa kích thước QR để đạt ~87x87 ô (to vừa khít khung như avatar)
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
    // Scale tối đa để mã QR to vừa vặn khung (29 modules * 3 = 87 ô pixel, chiếm 91% khung)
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

    // Thu thập các điểm xuất phát (từ Conway hoặc Avatar đang hiển thị)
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
      [57, 160, 237],
      [255, 255, 255],
      700,
      () => {
        // Vẽ mã QR sáng rõ hoàn chỉnh khi đã tụ xong
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#121921';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#ffffff';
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

    // Đếm ngược 10 giây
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
  }, [redirectTarget, displayMode, animateSwarm]);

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

    // Tạo các mầm sống Conway ngẫu nhiên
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
      [255, 255, 255],
      [57, 160, 237],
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
    <div className="border border-[#3a4a5b] rounded-2xl p-5 bg-[#161f27]/95 backdrop-blur shadow-xl flex flex-col items-center space-y-4">
      
      {/* Chỉ để chữ "notthing :))" trên đầu theo đúng yêu cầu */}
      <div
        onClick={handleToggleMode}
        className="w-full text-center text-xs tracking-widest text-[#dbdbdb] font-mono select-none cursor-pointer hover:text-[#39a0ed] transition-colors"
        title="Bấm để chuyển đổi giữa Conway và Logo"
      >
        notthing :))
      </div>

      {/* HỘP VUÔNG PIXEL MATRIX: Dùng chung 1 Canvas với 96x96 = 9,216 ô pixel */}
      <div
        onClick={handleToggleMode}
        className="relative rounded-xl border-2 border-[#3a4a5b] hover:border-[#39a0ed] p-1 bg-[#121921] shadow-inner cursor-pointer transition-colors group"
        title="Click để chuyển đổi Conway / Logo"
      >
        <canvas
          ref={canvasRef}
          width={GRID_SIZE * CELL_SIZE}
          height={GRID_SIZE * CELL_SIZE}
          className="w-[280px] h-[280px] sm:w-[384px] sm:h-[384px] rounded-lg block touch-none"
        />

        {/* Nút chỉ báo tinh tế ở góc khi hover */}
        {!redirectTarget && (
          <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-[#161f27]/85 border border-[#3a4a5b] text-zinc-300 pointer-events-none flex items-center gap-1 text-[10px] font-mono">
            {displayMode === 'logo' ? (
              <>
                <RefreshCw className="w-3 h-3 text-[#39a0ed]" />
                <span>Conway</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 text-[#39a0ed]" />
                <span>Logo</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* THÔNG BÁO CHUYỂN HƯỚNG 10 GIÂY VÀ HIỆN LINK KHI USER BẤM SẢN PHẨM */}
      {redirectTarget && (
        <div className="w-full p-3.5 rounded-xl border border-[#39a0ed]/50 bg-[#202b38] text-xs space-y-2 animate-fade-in font-mono">
          <div className="flex justify-between items-center text-white font-bold">
            <span className="flex items-center gap-1.5 text-[#39a0ed]">
              <span className="w-2 h-2 rounded-full bg-[#39a0ed] animate-ping" />
              Đang chuyển hướng sau {countdown} giây...
            </span>
            <button
              onClick={handleSmoothCancelRedirect}
              type="button"
              className="p-1 rounded hover:bg-[#3a4a5b] text-zinc-400 hover:text-white transition-colors cursor-pointer"
              title="Hủy chuyển hướng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-[#dbdbdb] truncate flex items-center gap-1.5">
            <span className="text-zinc-400">REDIRECT:</span>
            <a
              href={redirectTarget.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#39a0ed] underline hover:text-white flex items-center gap-1 truncate"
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
