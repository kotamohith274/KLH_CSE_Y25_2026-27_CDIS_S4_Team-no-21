import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  FileJson,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { ProviderBadge } from '../components/ProviderBadge';
import { StatusBadge } from '../components/StatusBadge';

export function HistoryPage() {
  const [provider, setProvider] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [s3Feedback, setS3Feedback] = useState(null);
  const [exportingS3, setExportingS3] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLogs({
        provider: provider === 'all' ? undefined : provider,
        status: status === 'all' ? undefined : status,
        search: search.trim() || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        page,
        page_size: pageSize,
      });
      setLogs(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err.message || 'Failed to load logs');
    } finally {
      setLoading(false);
    }
  }, [provider, status, search, startDate, endDate, page, pageSize]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleS3Export = async () => {
    setExportingS3(true);
    setS3Feedback(null);
    try {
      const res = await api.exportLogsToS3({
        provider: provider === 'all' ? undefined : provider,
        status: status === 'all' ? undefined : status,
      });
      setS3Feedback(res);
    } catch (err) {
      setS3Feedback({ uploaded: false, reason: err.message });
    } finally {
      setExportingS3(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Request History</h2>
          <p className="text-sm text-slate-400 mt-1">
            Searchable audit trail of all successful and failed Generative AI calls stored in MongoDB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.exportLogsUrl('json', {
              provider: provider === 'all' ? undefined : provider,
              status: status === 'all' ? undefined : status,
            })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            <FileJson className="w-3.5 h-3.5 text-cyan-400" />
            Export JSON
          </a>
          <a
            href={api.exportLogsUrl('csv', {
              provider: provider === 'all' ? undefined : provider,
              status: status === 'all' ? undefined : status,
            })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            <Download className="w-3.5 h-3.5 text-blue-400" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={handleS3Export}
            disabled={exportingS3}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600/20 hover:bg-blue-600/30 text-cyan-300 border border-cyan-500/30 disabled:opacity-60"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {exportingS3 ? 'Uploading...' : 'Snapshot to S3'}
          </button>
        </div>
      </div>

      {s3Feedback && (
        <div
          className={`rounded-xl p-3.5 text-xs border flex items-center justify-between gap-3 ${
            s3Feedback.uploaded
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <span>
            {s3Feedback.reason}
            {s3Feedback.s3_uri ? ` (${s3Feedback.s3_uri})` : ''}
          </span>
          <button type="button" onClick={() => setS3Feedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="glass-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search request ID, model, prompt, error..."
            className="w-full bg-[#070D19] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <select
          value={provider}
          onChange={(e) => {
            setProvider(e.target.value);
            setPage(1);
          }}
          className="bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
        >
          <option value="all">All Providers</option>
          <option value="ollama">Ollama</option>
          <option value="gemini">Google Gemini</option>
          <option value="openai">OpenAI</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
        >
          <option value="all">All Statuses</option>
          <option value="success">Success</option>
          <option value="error">Failed</option>
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
        />

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="flex-1 min-w-0 bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            onClick={loadLogs}
            className="p-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white shrink-0"
            title="Refresh logs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="glass-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Request ID</th>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Prompt / Error</th>
                <th className="px-4 py-3 font-medium text-right">Tokens</th>
                <th className="px-4 py-3 font-medium text-right">Latency</th>
                <th className="px-4 py-3 font-medium text-right">Est. Cost</th>
                <th className="px-4 py-3 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {!loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    No request logs match your current filter.
                  </td>
                </tr>
              ) : (
                logs.map((doc) => (
                  <tr
                    key={doc.request_id}
                    onClick={() => setSelectedDoc(doc)}
                    className="hover:bg-slate-800/40 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-mono text-cyan-300 whitespace-nowrap">
                      {doc.request_id.slice(0, 8)}...
                    </td>
                    <td className="px-4 py-3">
                      <ProviderBadge provider={doc.provider} />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">{doc.model}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3 max-w-[260px] truncate text-slate-300">
                      {doc.error_message || doc.prompt_preview || `[${doc.prompt_logging_mode}] (${doc.prompt_chars} chars)`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200 whitespace-nowrap">
                      {doc.total_tokens}{' '}
                      <span className="text-slate-500">
                        ({doc.input_tokens}/{doc.output_tokens})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-cyan-300 whitespace-nowrap">
                      {doc.latency_ms} ms
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200 whitespace-nowrap">
                      {doc.is_local_inference ? '$0.00 (Local)' : `$${Number(doc.estimated_cost || 0).toFixed(6)}`}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400 whitespace-nowrap">
                      {new Date(doc.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing <strong className="text-white">{logs.length}</strong> of{' '}
            <strong className="text-white">{total}</strong> records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MongoDB Record Detail Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">MongoDB Call Log Document</h4>
                <p className="text-xs font-mono text-cyan-300 mt-0.5">{selectedDoc.request_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-xs font-mono text-cyan-200 overflow-x-auto whitespace-pre-wrap">
              {JSON.stringify(selectedDoc, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
