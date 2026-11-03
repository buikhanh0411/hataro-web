import { Zap, Biohazard, Dna } from 'lucide-react';
import { LiveClock } from '../header/LiveClock';
import { LedGrid } from './LedGrid';
import { useLedMatrix } from '../../hooks/useLedMatrix';

export function HeroToy() {
  const {
    totalLeds,
    activeWhite,
    activeRed,
    activeMode,
    handleHover,
    handleClick,
    startConwayLife,
    startVirusOutbreak,
    triggerPulse,
    clear,
  } = useLedMatrix();

  return (
    <div className="border border-[#3a4a5b] rounded-2xl p-4 bg-[#161f27]/95 backdrop-blur space-y-3 shadow-lg">
      <div className="flex justify-between items-center">
        <LiveClock />

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Nút Conway's Game of Life */}
          <button
            onClick={startConwayLife}
            type="button"
            className={`text-[10px] px-2.5 py-1 rounded border transition-all active:scale-95 flex items-center gap-1 cursor-pointer font-semibold ${
              activeMode === 'conway'
                ? 'border-emerald-500 bg-emerald-600 text-white animate-pulse'
                : 'border-emerald-500/50 text-emerald-400 bg-emerald-950/30 hover:bg-emerald-600 hover:text-white'
            }`}
            title="Conway's Game of Life: Mô phỏng sự sinh sôi và tiến hóa của các tế bào"
          >
            <Dna className="w-3 h-3" />
            {activeMode === 'conway' ? 'LIFE EVOLVING' : '🧬 CONWAY'}
          </button>

          {/* Nút lây lan Virus */}
          <button
            onClick={() => startVirusOutbreak()}
            type="button"
            className={`text-[10px] px-2.5 py-1 rounded border transition-all active:scale-95 flex items-center gap-1 cursor-pointer font-semibold ${
              activeMode === 'virus'
                ? 'border-red-500 bg-red-600 text-white animate-pulse'
                : 'border-red-500/50 text-red-400 bg-red-950/30 hover:bg-red-600 hover:text-white'
            }`}
            title="Kích hoạt lây lan Virus ngẫu nhiên (hoặc click vào ô bất kỳ)"
          >
            <Biohazard className="w-3 h-3" />
            ☣ VIRUS
          </button>

          {/* Nút xung sóng */}
          <button
            onClick={triggerPulse}
            type="button"
            className="text-[10px] px-2 py-1 rounded border border-[#39a0ed]/40 text-[#39a0ed] bg-[#39a0ed]/10 hover:bg-[#39a0ed] hover:text-white transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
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

      <div className="flex justify-between items-center text-[10px] text-[#dbdbdb]/70 pt-0.5">
        <span>
          {activeMode === 'conway'
            ? '🧬 Conway\'s Game of Life đang chạy: Các tế bào tự sinh sôi và tiến hóa'
            : activeMode === 'virus'
            ? '☣ Virus đang lây lan: Click ô bất kỳ để tạo ổ dịch mới'
            : '💡 Chọn CONWAY để xem tế bào tự sống, hoặc click đèn để lây lan virus'}
        </span>
        <span className="text-[#39a0ed]">16x5 CELLULAR AUTOMATA</span>
      </div>
    </div>
  );
}
