import { Zap } from 'lucide-react';
import { LiveClock } from '../header/LiveClock';
import { LedGrid } from './LedGrid';
import { useLedMatrix } from '../../hooks/useLedMatrix';

export function HeroToy() {
  const {
    totalLeds,
    activeWhite,
    activeRed,
    handleHover,
    handleClick,
    triggerPulse,
    clear,
  } = useLedMatrix();

  return (
    <div className="border border-zinc-800 rounded-2xl p-4 bg-zinc-950/90 backdrop-blur space-y-3">
      <div className="flex justify-between items-center">
        <LiveClock />

        <div className="flex items-center gap-2">
          <button
            onClick={triggerPulse}
            type="button"
            className="text-[10px] px-2.5 py-1 rounded border border-red-600/40 text-red-400 bg-red-950/20 hover:bg-red-600 hover:text-white transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
          >
            <Zap className="w-3 h-3" />
            PULSE
          </button>
          <button
            onClick={clear}
            type="button"
            className="text-[10px] px-2 py-1 rounded border border-zinc-800 text-zinc-400 hover:text-white transition-all active:scale-95 cursor-pointer"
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
    </div>
  );
}
