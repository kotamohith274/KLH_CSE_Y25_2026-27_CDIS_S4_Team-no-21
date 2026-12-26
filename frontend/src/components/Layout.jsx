import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  History,
  LayoutDashboard,
  Menu,
  Settings,
  Terminal,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/playground', label: 'AI Playground', icon: Terminal },
  { path: '/history', label: 'Request History', icon: History },
  { path: '/comparison', label: 'Provider Comparison', icon: BarChart3 },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export function Layout({ currentPath, onNavigate, health, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const mongoOk = health?.services?.mongodb?.connected;
  const ollamaOk = health?.services?.ollama?.reachable;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Activity className="w-5 h-5 text-slate-950" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white leading-none">
              CloudLLM Monitor
            </h1>
            <p className="text-[11px] text-cyan-400 mt-1 font-medium">
              AI Observability & Cost Ops
            </p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentPath === item.path;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                onNavigate(item.path);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                active
                  ? 'bg-gradient-to-r from-blue-600/25 to-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  mongoOk ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-rose-400'
                }`}
              />
              MongoDB
            </span>
            <span className={`font-mono text-[11px] ${mongoOk ? 'text-emerald-300' : 'text-rose-300'}`}>
              {mongoOk === undefined ? 'Checking...' : mongoOk ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  ollamaOk ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'bg-amber-400'
                }`}
              />
              Ollama Local
            </span>
            <span className={`font-mono text-[11px] ${ollamaOk ? 'text-cyan-300' : 'text-amber-300'}`}>
              {ollamaOk === undefined ? 'Checking...' : ollamaOk ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 px-1 flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <div>
            <p className="text-slate-300 font-medium">KLH University • 25CS2206E</p>
            <p>Review-2 • Dec 2026</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070D19] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#0A1120] border-r border-slate-800/80 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#0A1120] border-r border-slate-800 h-full">
            <div className="flex justify-end p-2">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarContent()}
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#0A1120] border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-cyan-400" />
            <span className="font-bold text-sm text-white">CloudLLM Monitor</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
