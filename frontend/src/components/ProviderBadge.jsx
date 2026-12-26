import React from 'react';

const PROVIDER_STYLES = {
  ollama: {
    label: 'Ollama',
    classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  gemini: {
    label: 'Gemini',
    classes: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
  openai: {
    label: 'OpenAI',
    classes: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
};

export function ProviderBadge({ provider }) {
  const cfg = PROVIDER_STYLES[provider] || {
    label: provider,
    classes: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
}
