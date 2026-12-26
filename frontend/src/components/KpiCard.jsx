import React from 'react';

export function KpiCard({ title, value, subtitle, icon: Icon, accent = 'cyan', badge }) {
  const accents = {
    cyan: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    blue: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    rose: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
  };

  return (
    <div className="glass-card rounded-xl p-5 flex flex-col justify-between transition-all hover:border-cyan-400/35">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-white font-mono">{value}</p>
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-lg border ${accents[accent] || accents.cyan}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span className="truncate">{subtitle}</span>
        {badge && (
          <span className="shrink-0 rounded bg-slate-800/90 border border-slate-700 px-1.5 py-0.5 text-[11px] text-cyan-300">
            {badge}
          </span>
        )}
      </div>
    </div>
  );
}
