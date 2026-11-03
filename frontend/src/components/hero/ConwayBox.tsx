import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Play, Pause, RotateCcw, Sparkles } from 'lucide-react';

const GRID_SIZE = 36; // 36 x 36 = 1,296 pixels (Hộp vuông nhiều pixel sắc nét)
const CELL_SIZE = 10; // Kích thước mỗi pixel (360px x 360px)

export const ConwayBox: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(GRID_SIZE * GRID_SIZE));
  const isRunningRef = useRef<boolean>(true);
  const isDrawingRef = useRef<boolean>(false);

  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [generation, setGeneration] = useState<number>(0);
  const [population, setPopulation] = useState<number>(0);

  // Khởi tạo các mầm sống ban đầu ngẫu nhiên
  const seedRandom = useCallback(() => {
    const grid = gridRef.current;
    let count = 0;
    for (let i = 0; i < grid.length; i++) {
      const isAlive = Math.random() < 0.22 ? 1 : 0;
      grid[i] = isAlive;
      if (isAlive) count++;
    }
    setPopulation(count);
    setGeneration(0);
  }, []);

  // Xóa sạch lưới
  const clearGrid = useCallback(() => {
    gridRef.current.fill(0);
    setPopulation(0);
    setGeneration(0);
  }, []);

  // Đếm số hàng xóm sống (8 ô bao quanh với toroidal wrap)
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

  // Vẽ lưới lên Canvas bằng Web 2D API (Siêu nhẹ, 0% CPU, 60fps cho máy yếu)
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Nền hộp vuông chuẩn Water.css (#161f27)
    ctx.fillStyle = '#161f27';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Kẻ lưới pixel mờ (#202b38)
    ctx.strokeStyle = '#202b38';
    ctx.lineWidth = 1;

    const grid = gridRef.current;
    let aliveCount = 0;

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const isAlive = grid[y * GRID_SIZE + x] === 1;

        if (isAlive) {
          aliveCount++;
          // Tế bào sống: Màu xanh nước biển Water.css (#39a0ed) phát sáng
          ctx.fillStyle = '#39a0ed';
          ctx.shadowColor = '#39a0ed';
          ctx.shadowBlur = 6;
          ctx.fillRect(
            x * CELL_SIZE + 1,
            y * CELL_SIZE + 1,
            CELL_SIZE - 2,
            CELL_SIZE - 2
          );
          ctx.shadowBlur = 0; // reset shadow cho các phần tử khác
        } else {
          ctx.strokeRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }

    setPopulation(aliveCount);
  }, []);

  // Vòng lặp tiến hóa thế hệ theo đúng 4 quy luật Conway
  useEffect(() => {
    seedRandom();

    let animationFrameId: number;
    let lastTick = performance.now();
    const TICK_INTERVAL = 110; // ~9 thế hệ / giây -> Nhìn rất mượt và rõ nhịp tiến hóa

    const loop = (now: number) => {
      if (isRunningRef.current && now - lastTick >= TICK_INTERVAL) {
        lastTick = now;

        const currentGrid = gridRef.current;
        const nextGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
        let changes = 0;
        let totalAlive = 0;

        for (let y = 0; y < GRID_SIZE; y++) {
          for (let x = 0; x < GRID_SIZE; x++) {
            const idx = y * GRID_SIZE + x;
            const neighbors = countNeighbors(currentGrid, x, y);
            const isAlive = currentGrid[idx] === 1;

            // Quy luật Conway:
            // 1. Sống nếu có 2 hoặc 3 hàng xóm
            // 2. Tái sinh nếu chết nhưng có đúng 3 hàng xóm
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

        // Tự động gieo thêm mầm sống nếu hệ sinh thái bị tuyệt chủng
        if (totalAlive < 8 || changes === 0) {
          for (let i = 0; i < 40; i++) {
            const rx = Math.floor(Math.random() * GRID_SIZE);
            const ry = Math.floor(Math.random() * GRID_SIZE);
            nextGrid[ry * GRID_SIZE + rx] = 1;
          }
        }

        gridRef.current = nextGrid;
        setGeneration((g) => g + 1);
        draw();
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animationFrameId);
  }, [seedRandom, draw]);

  // Cho phép vẽ / thêm tế bào sống trực tiếp bằng chuột
  const handlePointerAction = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = Math.floor(((e.clientX - rect.left) * scaleX) / CELL_SIZE);
    const y = Math.floor(((e.clientY - rect.top) * scaleY) / CELL_SIZE);

    if (x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE) {
      const idx = y * GRID_SIZE + x;
      gridRef.current[idx] = 1; // Bật tế bào sống
      draw();
    }
  };

  const toggleRunning = () => {
    const nextState = !isRunning;
    setIsRunning(nextState);
    isRunningRef.current = nextState;
  };

  return (
    <div className="border border-[#3a4a5b] rounded-2xl p-5 bg-[#161f27]/95 backdrop-blur space-y-4 shadow-xl flex flex-col items-center">
      
      {/* Thanh Header của Hộp Conway */}
      <div className="w-full flex justify-between items-center pb-2 border-b border-[#3a4a5b]/60 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#39a0ed] animate-pulse" />
          <span className="font-bold text-white tracking-widest">
            CONWAY'S GAME OF LIFE
          </span>
          <span className="text-[10px] text-zinc-400 font-mono">
            [36x36 • 1,296 PIXELS]
          </span>
        </div>

        {/* Nút điều khiển tối giản */}
        <div className="flex items-center gap-2">
          <button
            onClick={toggleRunning}
            type="button"
            className="p-1.5 rounded border border-[#3a4a5b] bg-[#202b38] hover:bg-[#39a0ed] hover:text-white transition-colors cursor-pointer text-zinc-300"
            title={isRunning ? 'Tạm dừng' : 'Tiếp tục'}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={seedRandom}
            type="button"
            className="p-1.5 rounded border border-[#3a4a5b] bg-[#202b38] hover:bg-[#39a0ed] hover:text-white transition-colors cursor-pointer text-zinc-300"
            title="Gieo mầm ngẫu nhiên mới"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={clearGrid}
            type="button"
            className="p-1.5 rounded border border-[#3a4a5b] bg-[#202b38] hover:bg-red-500 hover:text-white transition-colors cursor-pointer text-zinc-300"
            title="Xóa trắng bảng vẽ"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* HỘP VUÔNG PIXEL CONWAY CANVAS */}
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
          className="w-[300px] h-[300px] sm:w-[360px] sm:h-[360px] cursor-crosshair rounded-lg block touch-none"
        />
      </div>

      {/* Thông số bên dưới hộp vuông */}
      <div className="w-full flex justify-between items-center text-[11px] text-[#dbdbdb]/70 font-mono pt-1">
        <span>GEN: #{generation} • TẾ BÀO SỐNG: {population}</span>
        <span className="text-[#39a0ed]">RÊ CHUỘT VẼ TẾ BÀO SỐNG ↗</span>
      </div>

    </div>
  );
};
