import React, { useRef, useEffect, useState, useCallback } from 'react';
import QRCode from 'qrcode';
import { ExternalLink, X } from 'lucide-react';

const GRID_SIZE = 36; // 36 x 36
const CELL_SIZE = 10; // 360px x 360px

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

export const ConwayBox: React.FC<ConwayBoxProps> = ({
  redirectTarget,
  onCancelRedirect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(GRID_SIZE * GRID_SIZE));
  const isRunningRef = useRef<boolean>(true);
  const isDrawingRef = useRef<boolean>(false);

  const [countdown, setCountdown] = useState<number>(5);
  const [isAssemblingQR, setIsAssemblingQR] = useState<boolean>(false);

  // Khởi tạo hạt mầm ngẫu nhiên cho Conway
  const seedRandom = useCallback(() => {
    const grid = gridRef.current;
    for (let i = 0; i < grid.length; i++) {
      grid[i] = Math.random() < 0.22 ? 1 : 0;
    }
  }, []);

  // Vẽ Conway bình thường
  const drawConway = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#161f27';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#202b38';
    ctx.lineWidth = 1;

    const grid = gridRef.current;

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const isAlive = grid[y * GRID_SIZE + x] === 1;

        if (isAlive) {
          ctx.fillStyle = '#39a0ed';
          ctx.shadowColor = '#39a0ed';
          ctx.shadowBlur = 6;
          ctx.fillRect(
            x * CELL_SIZE + 1,
            y * CELL_SIZE + 1,
            CELL_SIZE - 2,
            CELL_SIZE - 2
          );
          ctx.shadowBlur = 0;
        } else {
          ctx.strokeRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }
  }, []);

  // Vòng lặp Conway chuẩn
  useEffect(() => {
    if (redirectTarget) return; // Nếu đang trong chế độ QR thì dừng Conway

    seedRandom();
    isRunningRef.current = true;

    let animationFrameId: number;
    let lastTick = performance.now();
    const TICK_INTERVAL = 110;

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
          for (let x = 0; x < GRID_SIZE; x++) {
            const idx = y * GRID_SIZE + x;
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

        if (totalAlive < 8 || changes === 0) {
          for (let i = 0; i < 40; i++) {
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

    animationFrameId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animationFrameId);
  }, [redirectTarget, seedRandom, drawConway]);

  // HIỆU ỨNG TỤ HỌP TẾ BÀO THÀNH QR CODE KHI CLICK SẢN PHẨM
  useEffect(() => {
    if (!redirectTarget) {
      setIsAssemblingQR(false);
      setCountdown(5);
      return;
    }

    setIsAssemblingQR(true);
    setCountdown(5);

    // 1. Tạo ma trận QR Code thật từ URL của sản phẩm
    const qrTargetUrl = redirectTarget.url.startsWith('http')
      ? redirectTarget.url
      : window.location.origin;

    const qrData = QRCode.create(qrTargetUrl, { errorCorrectionLevel: 'M' });
    const qrSize = qrData.modules.size;
    const offsetX = Math.max(0, Math.floor((GRID_SIZE - qrSize) / 2));
    const offsetY = Math.max(0, Math.floor((GRID_SIZE - qrSize) / 2));

    // Lấy danh sách tất cả các điểm đen cần có của QR
    const qrTargetPoints: { x: number; y: number }[] = [];
    for (let y = 0; y < qrSize; y++) {
      for (let x = 0; x < qrSize; x++) {
        if (qrData.modules.get(x, y)) {
          qrTargetPoints.push({ x: x + offsetX, y: y + offsetY });
        }
      }
    }

    // 2. Thu thập các tế bào đang sống hiện tại làm điểm xuất phát
    const currentAlivePoints: { x: number; y: number }[] = [];
    const grid = gridRef.current;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (grid[y * GRID_SIZE + x] === 1) {
          currentAlivePoints.push({ x, y });
        }
      }
    }

    // 3. Ghép cặp particles: nếu thiếu tế bào sống thì tự sinh thêm từ viền ngoài bay vào
    const particles: Particle[] = qrTargetPoints.map((target, idx) => {
      let startX: number;
      let startY: number;

      if (idx < currentAlivePoints.length) {
        startX = currentAlivePoints[idx].x;
        startY = currentAlivePoints[idx].y;
      } else {
        // Sinh ngẫu nhiên từ ngoài màn hình bay vào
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

    // 4. Animation tụ họp particles bay về đích QR (trong 900ms)
    let startTime: number | null = null;
    const DURATION = 900;
    let animId: number;

    const renderQRSwarm = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / DURATION);

      // Easing cubic out
      const ease = 1 - Math.pow(1 - progress, 3);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Xóa nền
      ctx.fillStyle = '#161f27';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#39a0ed';
      ctx.shadowColor = '#39a0ed';
      ctx.shadowBlur = 4;

      // Vẽ từng particle đang bay về vị trí mã QR
      for (const p of particles) {
        p.currentX = p.startX + (p.targetX - p.startX) * ease;
        p.currentY = p.startY + (p.targetY - p.startY) * ease;

        const drawX = Math.round(p.currentX * CELL_SIZE);
        const drawY = Math.round(p.currentY * CELL_SIZE);

        ctx.fillRect(drawX + 1, drawY + 1, CELL_SIZE - 1, CELL_SIZE - 1);
      }

      ctx.shadowBlur = 0;

      if (progress < 1) {
        animId = requestAnimationFrame(renderQRSwarm);
      } else {
        // Đã khóa vị trí -> vẽ QR tĩnh sắc nét tuyệt đối để camera quét được 100%
        ctx.fillStyle = '#161f27';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Khung trắng sáng của QR
        ctx.fillStyle = '#ffffff';
        for (const target of qrTargetPoints) {
          ctx.fillRect(
            target.x * CELL_SIZE + 1,
            target.y * CELL_SIZE + 1,
            CELL_SIZE - 1,
            CELL_SIZE - 1
          );
        }
      }
    };

    animId = requestAnimationFrame(renderQRSwarm);

    // 5. Đếm ngược 5 giây rồi chuyển hướng
    const timerInterval = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timerInterval);
          if (redirectTarget.url && redirectTarget.url !== '#') {
            window.open(redirectTarget.url, '_blank');
          }
          onCancelRedirect();
          return 0;
        }
        return c - 1;
      });
    }, 1000);

    return () => {
      cancelAnimationFrame(animId);
      clearInterval(timerInterval);
    };
  }, [redirectTarget, onCancelRedirect]);

  // Vẽ tự do khi click chuột trong chế độ Conway
  const handlePointerAction = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isAssemblingQR) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = Math.floor(((e.clientX - rect.left) * scaleX) / CELL_SIZE);
    const y = Math.floor(((e.clientY - rect.top) * scaleY) / CELL_SIZE);

    if (x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE) {
      gridRef.current[y * GRID_SIZE + x] = 1;
      drawConway();
    }
  };

  return (
    <div className="border border-[#3a4a5b] rounded-2xl p-5 bg-[#161f27]/95 backdrop-blur shadow-xl flex flex-col items-center space-y-4">
      
      {/* Chỉ để chữ "notthing :))" trên đầu theo đúng yêu cầu */}
      <div className="w-full text-center text-xs tracking-widest text-[#dbdbdb] font-mono select-none">
        notthing :))
      </div>

      {/* HỘP VUÔNG CANVAS (1,296 PIXELS) */}
      <div className="relative rounded-xl border-2 border-[#3a4a5b] p-1 bg-[#121921] shadow-inner">
        <canvas
          ref={canvasRef}
          width={GRID_SIZE * CELL_SIZE}
          height={GRID_SIZE * CELL_SIZE}
          onPointerDown={(e) => {
            isDrawingRef.current = true;
            handlePointerAction(e);
          }}
          onPointerMove={(e) => {
            if (isDrawingRef.current) handlePointerAction(e);
          }}
          onPointerUp={() => {
            isDrawingRef.current = false;
          }}
          onPointerLeave={() => {
            isDrawingRef.current = false;
          }}
          className="w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] cursor-crosshair rounded-lg block touch-none"
        />
      </div>

      {/* THÔNG BÁO CHUYỂN HƯỚNG VÀ HIỆN LINK KHI USER BẤM SẢN PHẨM */}
      {redirectTarget && (
        <div className="w-full p-3.5 rounded-xl border border-[#39a0ed]/50 bg-[#202b38] text-xs space-y-2 animate-fade-in font-mono">
          <div className="flex justify-between items-center text-white font-bold">
            <span className="flex items-center gap-1.5 text-[#39a0ed]">
              <span className="w-2 h-2 rounded-full bg-[#39a0ed] animate-ping" />
              Đang chuyển hướng sau {countdown} giây...
            </span>
            <button
              onClick={onCancelRedirect}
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
