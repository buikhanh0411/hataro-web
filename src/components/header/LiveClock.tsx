import { useLiveClock } from '../../hooks/useLiveClock';

export function LiveClock() {
  const time = useLiveClock();

  return (
    <div className="text-xl font-bold tracking-widest text-white flex items-center gap-2">
      <span>{time}</span>
      <span className="text-[9px] text-red-500 px-1.5 py-0.5 rounded border border-red-500/30 flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
        LIVE
      </span>
    </div>
  );
}
