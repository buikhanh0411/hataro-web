import { Zap, Biohazard } from 'lucide-react';
import { LiveClock } from '../header/LiveClock';
import { LedGrid } from './LedGrid';
import { useLedMatrix } from '../../hooks/useLedMatrix';

export function HeroToy() {
  const {
    totalLeds,
    activeWhite,
    activeRed,
    isVirusRunning,
    handleHover,
    handleClick,
    startVirusOutbreak,
    triggerPulse,
    clear,
  } = useLedMatrix();

  return (
    <div className="border border-[#3a4a5b] rounded-2xl p-4 bg-[#161f27]/95 backdrop-blur space-y-3 shadow-lg">
      <div className="flex justify-between items-center">
        <LiveClock />

        <div className="flex items-center gap-2">
          {/* Nút lây lan Virus ngẫu nhiên */}
          <button
            onClick={() => startVirusOutbreak()}
            type="button"
            className={`text-[10px] px-2.5 py-1 rounded border transition-all active:scale-95 flex items-center gap-1 cursor-pointer font-semibold ${
              isVirusRunning
                ? 'border-red-500 bg-red-600 text-white animate-pulse'
                : 'border-red-500/50 text-red-400 bg-red-950/30 hover:bg-red-600 hover:text-white'
            }`}
            title="Bấm để kích hoạt lây lan Virus ngẫu nhiên (hoặc click vào bất kỳ bóng đèn nào)"
          >
            <Biohazard className="w-3 h-3" />
            {isVirusRunning ? 'VIRUS SPREADING...' : '☣ VIRUS'}
          </button>

          {/* Nút xung sóng */}
          <button
            onClick={triggerPulse}
            type="button"
            className="text-[10px] px-2.5 py-1 rounded border border-[#39a0ed]/40 text-[#39a0ed] bg-[#39a0ed]/10 hover:bg-[#39a0ed] hover:text-white transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
          >
            <Zap className="w-3 h-3" />
            PULSE
          </button>

          {/* Nút xóa */}
          <button
            onClick={clear}
            type="button"
            className="text-[10px] px-2 py-1 rounded border border-[#3a4a5b] text-zinc-400 hover:text-white transition-all active:scale-95 cursor-pointer"
          >
            CLEAR
          </button>
        </div>
      </div>

      <LedGrid
        totalLeds={totalLeds}
        activeWhite={activeWhite}
        activeRed={activeRed}
        onHover={handleHover}
        onClick={handleClick}
      />

      <div className="flex justify-between items-center text-[10px] text-zinc-400 pt-0.5">
        <span>💡 Click vào bất kỳ bóng đèn nào để chọn ô F0 phát tán virus</span>
        <span className="text-[#39a0ed]">16x5 CONTAGION MATRIX</span>
      </div>
    </div>
  );
}
