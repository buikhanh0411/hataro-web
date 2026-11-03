import { Cpu, QrCode } from 'lucide-react';

export function SpecBar() {
  return (
    <div className="grid grid-cols-3 gap-2 text-[10px] text-zinc-400">
      <div className="p-2 rounded-lg border border-zinc-850/80 bg-zinc-950/50 flex items-center gap-2">
        <Cpu className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        <span className="truncate">STACK: REACT + TW</span>
      </div>
      <div className="p-2 rounded-lg border border-zinc-850/80 bg-zinc-950/50 flex items-center gap-2">
        <QrCode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        <span className="truncate">GATEWAY: SEPAY QR</span>
      </div>
      <div className="p-2 rounded-lg border border-zinc-850/80 bg-zinc-950/50 flex items-center gap-2 text-emerald-400">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
        <span className="truncate">STATUS: AVAILABLE</span>
      </div>
    </div>
  );
}
