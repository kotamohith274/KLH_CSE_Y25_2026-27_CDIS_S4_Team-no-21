import React from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

export function StatusBadge({ status }) {
  const isSuccess = status === 'success';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
        isSuccess
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
      }`}
    >
      {isSuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
      {isSuccess ? 'Success' : 'Failed'}
    </span>
  );
}
