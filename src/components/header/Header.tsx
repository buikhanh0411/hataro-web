import { Clock } from 'lucide-react';

export function Header() {
  return (
    <header className="flex justify-between items-center pb-3 border-b border-zinc-800">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
        <span className="text-xs font-bold tracking-widest text-white">HATARO // 01</span>
      </div>
      <div className="flex items-center gap-3 text-[11px] text-zinc-400">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-emerald-400" />
          HANOI (UTC+7)
        </span>
        <span className="text-zinc-600">|</span>
        <span>2026</span>
      </div>
    </header>
  );
}
