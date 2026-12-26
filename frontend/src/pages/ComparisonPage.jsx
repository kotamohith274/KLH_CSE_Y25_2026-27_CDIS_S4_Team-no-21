import React, { useEffect, useState } from 'react';
import { BarChart3, Clock, Coins, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { ProviderBadge } from '../components/ProviderBadge';

export function ComparisonPage() {
  const [analytics, setAnalytics] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [summaryRes, settingsRes] = await Promise.all([
        api.getAnalyticsSummary(),
        api.getSettings(),
      ]);
      setAnalytics(summaryRes);
      setSettings(settingsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const providers = analytics?.provider_breakdown || [];
  const models = analytics?.model_breakdown || [];
  const pricingProviders = settings?.pricing?.providers || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Provider Comparison</h2>
          <p className="text-sm text-slate-400 mt-1">
            Compare performance, token efficiency, reliability, and configured cost structure across Ollama, Gemini, and OpenAI.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Live Provider Telemetry Cards */}
      {providers.length === 0 ? (
        <div className="glass-card rounded-xl p-8 text-center text-sm text-slate-400">
          No provider telemetry recorded yet. Run prompts across providers in the AI Playground to compare live metrics.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {providers.map((p) => (
              <div key={p.provider} className="glass-card rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <ProviderBadge provider={p.provider} />
                  <span className="text-xs font-mono text-slate-400">{p.requests} requests</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-cyan-400" /> Avg Latency
                    </span>
                    <p className="text-base font-bold font-mono text-cyan-300 mt-1">
                      {p.avg_latency_ms} ms
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Min {p.fastest_latency_ms} / Max {p.slowest_latency_ms}
                    </p>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                    <span className="text-slate-400 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" /> Success Rate
                    </span>
                    <p className="text-base font-bold font-mono text-white mt-1">{p.success_rate}%</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {p.successful_requests} ok • {p.failed_requests} fail
                    </p>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                    <span className="text-slate-400 flex items-center gap-1">
                      <BarChart3 className="w-3 h-3 text-blue-400" /> Total Tokens
                    </span>
                    <p className="text-base font-bold font-mono text-white mt-1">
                      {p.total_tokens.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Coins className="w-3 h-3 text-amber-400" /> Est. Cost
                    </span>
                    <p className="text-base font-bold font-mono text-white mt-1">
                      {p.provider === 'ollama' ? '$0.00 API' : `$${p.estimated_cost.toFixed(6)}`}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-card rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white">Latency Profile per Provider (ms)</h3>
              <p className="text-xs text-slate-400 mb-4">Fastest, Average, and Slowest response times</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={providers}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="provider" stroke="#64748B" fontSize={12} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1324',
                        borderColor: '#1E293B',
                        borderRadius: '0.5rem',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="fastest_latency_ms" name="Fastest (ms)" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_latency_ms" name="Average (ms)" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="slowest_latency_ms" name="Slowest (ms)" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white">Model-Level Breakdown</h3>
              <p className="text-xs text-slate-400 mb-4">Aggregated metrics grouped by provider & model</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-2">Provider</th>
                      <th className="pb-2">Model</th>
                      <th className="pb-2 text-right">Requests</th>
                      <th className="pb-2 text-right">Success %</th>
                      <th className="pb-2 text-right">Tokens</th>
                      <th className="pb-2 text-right">Avg Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {models.map((m) => (
                      <tr key={`${m.provider}-${m.model}`}>
                        <td className="py-2.5 pr-2">
                          <ProviderBadge provider={m.provider} />
                        </td>
                        <td className="py-2.5 pr-2 font-mono text-slate-200">{m.model}</td>
                        <td className="py-2.5 pr-2 text-right font-mono">{m.requests}</td>
                        <td className="py-2.5 pr-2 text-right font-mono text-emerald-300">
                          {m.success_rate}%
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono">
                          {m.total_tokens.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right font-mono text-cyan-300">
                          {m.avg_latency_ms} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Reference Rate Card */}
      <div className="glass-card rounded-xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Configured Model Cost Reference (USD / 1M Tokens)</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Loaded from configuration (<code className="font-mono text-cyan-300">pricing_config.json</code> + Settings overrides). Editable in Settings.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Provider</th>
                <th className="py-2 pr-4">Model</th>
                <th className="py-2 pr-4 text-right">Input / 1M</th>
                <th className="py-2 pr-4 text-right">Output / 1M</th>
                <th className="py-2">Billing Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {Object.entries(pricingProviders).map(([provName, pInfo]) =>
                Object.entries(pInfo.models || {})
                  .filter(([modelName]) => modelName !== 'default')
                  .map(([modelName, rates]) => (
                    <tr key={`${provName}-${modelName}`}>
                      <td className="py-2.5 pr-4">
                        <ProviderBadge provider={provName} />
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-200">{modelName}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-cyan-300">
                        ${Number(rates.input_price_per_1m).toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-blue-300">
                        ${Number(rates.output_price_per_1m).toFixed(2)}
                      </td>
                      <td className="py-2.5 text-slate-400">{pInfo.billing_note}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
