import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  AlertCircle,
  Clock,
  Coins,
  Cpu,
  Filter,
  RefreshCw,
  ShieldCheck,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { KpiCard } from '../components/KpiCard';
import { ProviderBadge } from '../components/ProviderBadge';
import { StatusBadge } from '../components/StatusBadge';

function formatCost(value) {
  const num = Number(value || 0);
  if (num === 0) return '$0.0000';
  if (num < 0.01) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(4)}`;
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString();
}

export function DashboardPage({ onNavigate }) {
  const [provider, setProvider] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [granularity, setGranularity] = useState('hour');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLog, setSelectedLog] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAnalyticsSummary({
        provider: provider === 'all' ? undefined : provider,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        granularity,
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [provider, startDate, endDate, granularity]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const kpis = data?.kpis || {
    total_requests: 0,
    successful_requests: 0,
    failed_requests: 0,
    success_rate: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_tokens: 0,
    estimated_total_cost: 0,
    avg_latency_ms: 0,
    fastest_latency_ms: 0,
    slowest_latency_ms: 0,
  };

  const successPieData = [
    { name: 'Successful', value: kpis.successful_requests, color: '#10B981' },
    { name: 'Failed', value: kpis.failed_requests, color: '#F43F5E' },
  ].filter((d) => d.value > 0);

  const providerChartData = data?.provider_breakdown || [];
  const timeseries = data?.timeseries || [];
  const recentRequests = data?.recent_requests || [];
  const errorBreakdown = data?.error_breakdown || [];

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Monitoring Dashboard</h2>
          <p className="text-sm text-slate-400 mt-1">
            Live telemetry aggregated directly from MongoDB <code className="text-cyan-300 font-mono text-xs">llm_monitoring.call_logs</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-[#0D162B] border border-slate-800 rounded-lg px-3 py-1.5">
            <Filter className="w-3.5 h-3.5 text-cyan-400" />
            <select
              aria-label="Filter by provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none"
            >
              <option value="all" className="bg-slate-900">All Providers</option>
              <option value="ollama" className="bg-slate-900">Ollama</option>
              <option value="gemini" className="bg-slate-900">Google Gemini</option>
              <option value="openai" className="bg-slate-900">OpenAI</option>
            </select>
          </div>

          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="bg-[#0D162B] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          />
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="bg-[#0D162B] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          />

          <select
            aria-label="Chart granularity"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value)}
            className="bg-[#0D162B] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
          >
            <option value="hour" className="bg-slate-900">Hourly</option>
            <option value="day" className="bg-slate-900">Daily</option>
          </select>

          {(provider !== 'all' || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setProvider('all');
                setStartDate('');
                setEndDate('');
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs text-slate-300 bg-slate-800 hover:bg-slate-700"
            >
              Clear
            </button>
          )}

          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 flex items-center gap-3 text-rose-200 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <KpiCard
          title="Total AI Requests"
          value={formatNumber(kpis.total_requests)}
          subtitle={`${kpis.successful_requests} ok • ${kpis.failed_requests} failed`}
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          title="Tokens Consumed"
          value={formatNumber(kpis.total_tokens)}
          subtitle={`In: ${formatNumber(kpis.total_input_tokens)} • Out: ${formatNumber(kpis.total_output_tokens)}`}
          icon={Cpu}
          accent="cyan"
        />
        <KpiCard
          title="Estimated Cost"
          value={formatCost(kpis.estimated_total_cost)}
          subtitle="Configurable rate estimate (USD)"
          badge="Estimated"
          icon={Coins}
          accent="amber"
        />
        <KpiCard
          title="Avg Response Time"
          value={`${Number(kpis.avg_latency_ms).toLocaleString()} ms`}
          subtitle={`Fastest: ${Number(kpis.fastest_latency_ms).toLocaleString()}ms • Slowest: ${Number(kpis.slowest_latency_ms).toLocaleString()}ms`}
          icon={Clock}
          accent="cyan"
        />
        <KpiCard
          title="Success Rate"
          value={`${kpis.success_rate}%`}
          subtitle={`${kpis.successful_requests} of ${kpis.total_requests} succeeded`}
          icon={ShieldCheck}
          accent={kpis.success_rate >= 90 || kpis.total_requests === 0 ? 'emerald' : 'rose'}
        />
      </div>

      {/* Cost disclaimer */}
      <div className="rounded-lg bg-slate-900/70 border border-slate-800/90 px-4 py-2.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-cyan-300">Cost Transparency:</strong> Estimated costs are computed from configurable model pricing rather than official provider billing. Local Ollama inference has <span className="text-slate-200 font-medium">$0.00 API fees</span>, while local compute/RAM/electricity costs still apply.
        </span>
        <button
          type="button"
          onClick={() => onNavigate('/playground')}
          className="inline-flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-medium"
        >
          <Terminal className="w-3.5 h-3.5" />
          Run Prompt in Playground
        </button>
      </div>

      {/* Empty State Banner if zero requests */}
      {!loading && kpis.total_requests === 0 ? (
        <div className="glass-card rounded-xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto">
            <Zap className="w-6 h-6 text-cyan-400" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-semibold text-white">No AI Requests Recorded Yet</h3>
            <p className="text-sm text-slate-400">
              Your MongoDB <code className="text-cyan-300 font-mono">call_logs</code> collection has no matching entries for this filter. Send a prompt in the AI Playground to generate real telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/playground')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-slate-950 font-semibold text-sm transition"
          >
            <Terminal className="w-4 h-4" />
            Launch AI Playground
          </button>
        </div>
      ) : (
        <>
          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="glass-card rounded-xl p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Token Usage Over Time</h3>
                  <p className="text-xs text-slate-400">Input vs Output tokens grouped by {granularity} (UTC)</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeseries}>
                    <defs>
                      <linearGradient id="gradInput" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradOutput" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="bucket" stroke="#64748B" fontSize={11} />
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
                    <Area
                      type="monotone"
                      dataKey="input_tokens"
                      name="Input Tokens"
                      stroke="#3B82F6"
                      fill="url(#gradInput)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="output_tokens"
                      name="Output Tokens"
                      stroke="#22D3EE"
                      fill="url(#gradOutput)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-xl p-5 flex flex-col">
              <h3 className="text-sm font-semibold text-white">Success vs Failed Requests</h3>
              <p className="text-xs text-slate-400 mb-3">Reliability distribution</p>
              <div className="h-56 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={successPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={4}
                    >
                      {successPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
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
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 pt-3 border-t border-slate-800 grid grid-cols-2 gap-2 text-center">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg py-2">
                  <p className="text-[11px] text-emerald-300">Successful</p>
                  <p className="text-base font-bold font-mono text-white">{kpis.successful_requests}</p>
                </div>
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg py-2">
                  <p className="text-[11px] text-rose-300">Failed</p>
                  <p className="text-base font-bold font-mono text-white">{kpis.failed_requests}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-card rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white">Provider-wise Usage Comparison</h3>
              <p className="text-xs text-slate-400 mb-4">Tokens consumed & total requests per provider</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={providerChartData}>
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
                    <Bar dataKey="input_tokens" name="Input Tokens" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="output_tokens" name="Output Tokens" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white">Estimated Cost Comparison (USD)</h3>
              <p className="text-xs text-slate-400 mb-4">Estimated API spend per provider (Ollama local = $0 API)</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={providerChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="provider" stroke="#64748B" fontSize={12} />
                    <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => `$${v}`} />
                    <Tooltip
                      formatter={(val) => formatCost(val)}
                      contentStyle={{
                        backgroundColor: '#0B1324',
                        borderColor: '#1E293B',
                        borderRadius: '0.5rem',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="estimated_cost" name="Estimated Cost (USD)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Failure Tracking & Recent Request History */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Failure Tracking</h3>
                <span className="text-xs font-mono text-rose-300">{kpis.failed_requests} total errors</span>
              </div>
              {errorBreakdown.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No failed requests logged in this view.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {errorBreakdown.map((err, idx) => (
                    <div
                      key={`${err.provider}-${err.error_type}-${idx}`}
                      className="rounded-lg bg-rose-500/5 border border-rose-500/20 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ProviderBadge provider={err.provider} />
                          <span className="text-xs font-mono text-rose-300">{err.error_type}</span>
                        </div>
                        <span className="text-xs font-bold font-mono text-white">×{err.count}</span>
                      </div>
                      <p className="text-xs text-slate-300 line-clamp-2">{err.latest_message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-card rounded-xl p-5 xl:col-span-2 overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Recent Request History</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('/history')}
                  className="text-xs text-cyan-300 hover:text-cyan-200 font-medium"
                >
                  View All Logs →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-2.5 font-medium">Provider / Model</th>
                      <th className="pb-2.5 font-medium">Status</th>
                      <th className="pb-2.5 font-medium text-right">Tokens (In/Out)</th>
                      <th className="pb-2.5 font-medium text-right">Latency</th>
                      <th className="pb-2.5 font-medium text-right">Est. Cost</th>
                      <th className="pb-2.5 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {recentRequests.map((item) => (
                      <tr
                        key={item.request_id}
                        onClick={() => setSelectedLog(item)}
                        className="hover:bg-slate-800/40 cursor-pointer transition"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <ProviderBadge provider={item.provider} />
                            <span className="font-mono text-slate-200 truncate max-w-[140px]">
                              {item.model}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-200">
                          {item.total_tokens}{' '}
                          <span className="text-slate-500">
                            ({item.input_tokens}/{item.output_tokens})
                          </span>
                          {item.tokens_estimated && (
                            <span className="ml-1 text-[10px] text-amber-300">[Est]</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-cyan-300">
                          {item.latency_ms} ms
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-200">
                          {item.is_local_inference ? '$0.00 (Local)' : formatCost(item.estimated_cost)}
                        </td>
                        <td className="py-2.5 text-right text-slate-400 whitespace-nowrap">
                          {new Date(item.timestamp).toLocaleTimeString()}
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

      {/* Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Request Telemetry Record</h4>
                <p className="text-xs font-mono text-cyan-300 mt-0.5">{selectedLog.request_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-900/90 rounded-lg p-3 border border-slate-800">
                <span className="text-slate-400">Provider / Model</span>
                <p className="font-mono text-white mt-1">
                  {selectedLog.provider} / {selectedLog.model}
                </p>
              </div>
              <div className="bg-slate-900/90 rounded-lg p-3 border border-slate-800">
                <span className="text-slate-400">Latency</span>
                <p className="font-mono text-cyan-300 mt-1">{selectedLog.latency_ms} ms</p>
              </div>
              <div className="bg-slate-900/90 rounded-lg p-3 border border-slate-800">
                <span className="text-slate-400">Tokens ({selectedLog.token_source})</span>
                <p className="font-mono text-white mt-1">
                  {selectedLog.input_tokens} in + {selectedLog.output_tokens} out = {selectedLog.total_tokens}
                </p>
              </div>
            </div>

            {selectedLog.prompt_preview && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-400">Prompt Preview</p>
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 whitespace-pre-wrap">
                  {selectedLog.prompt_preview}
                </pre>
              </div>
            )}

            {selectedLog.response_preview && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-400">Response Preview</p>
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 whitespace-pre-wrap">
                  {selectedLog.response_preview}
                </pre>
              </div>
            )}

            {selectedLog.error_message && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                <strong>{selectedLog.error_type}:</strong> {selectedLog.error_message}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
