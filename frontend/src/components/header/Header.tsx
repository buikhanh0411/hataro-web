import { Clock } from 'lucide-react';

export function Header() {
  return (
    <header className="flex justify-between items-center pb-3 border-b border-[#3a4a5b]">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
        <span className="text-xs font-bold tracking-widest text-white">HATARO // 01</span>
      </div>
      <div className="flex items-center gap-3 text-[11px] text-[#dbdbdb]">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-emerald-400" />
          HANOI (UTC+7)
        </span>
        <span className="text-[#3a4a5b]">|</span>
        <span>2026</span>
      </div>
    </header>
  );
}
