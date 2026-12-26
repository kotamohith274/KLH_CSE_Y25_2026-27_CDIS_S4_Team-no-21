import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Cpu,
  Database,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { ProviderBadge } from '../components/ProviderBadge';
import { StatusBadge } from '../components/StatusBadge';

const DEMO_PROMPTS = [
  {
    label: 'Cloud Observability',
    text: 'Explain why centralized AI request monitoring (tokens, latency, failure rates, and cost estimation) is essential for cloud-native LLM applications in 4 concise bullet points.',
  },
  {
    label: 'EC2 vs Serverless',
    text: 'Compare deploying a FastAPI + MongoDB AI gateway on Amazon EC2 inside an Amazon VPC versus serverless architecture.',
  },
  {
    label: 'Token Economics',
    text: 'Summarize how prompt length and output token limits affect Generative AI API costs and response latency.',
  },
];

export function PlaygroundPage({ onRequestCompleted }) {
  const [providers, setProviders] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('ollama');
  const [selectedModel, setSelectedModel] = useState('llama3.2:latest');
  const [prompt, setPrompt] = useState(DEMO_PROMPTS[0].text);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(512);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [transportError, setTransportError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingProviders(true);
      try {
        const list = await api.getProviders();
        if (!active) return;
        setProviders(list);
        const defaultProv = list.find((p) => p.provider === 'ollama') || list[0];
        if (defaultProv) {
          setSelectedProvider(defaultProv.provider);
          setSelectedModel(defaultProv.models[0] || defaultProv.default_model);
        }
      } catch (err) {
        if (active) setTransportError(err.message);
      } finally {
        if (active) setLoadingProviders(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const currentProviderInfo = providers.find((p) => p.provider === selectedProvider);

  const handleProviderChange = (provName) => {
    setSelectedProvider(provName);
    const info = providers.find((p) => p.provider === provName);
    if (info) {
      setSelectedModel(info.models[0] || info.default_model);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || submitting) return;
    setSubmitting(true);
    setTransportError(null);
    setResult(null);
    try {
      const response = await api.runPrompt({
        provider: selectedProvider,
        model: selectedModel,
        prompt: prompt.trim(),
        system_prompt: systemPrompt.trim() || null,
        temperature: Number(temperature),
        max_tokens: Number(maxTokens),
      });
      setResult(response);
      if (onRequestCompleted) onRequestCompleted();
    } catch (err) {
      setTransportError(err.message || 'Failed to execute AI request');
    } finally {
      setSubmitting(false);
    }
  };

  const copyResponse = () => {
    if (!result?.response_text) return;
    navigator.clipboard?.writeText(result.response_text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-white">AI Playground</h2>
        <p className="text-sm text-slate-400 mt-1">
          Submit real prompts through the FastAPI AI Gateway. Every response and failure is automatically logged to MongoDB with token, latency, and cost metrics.
        </p>
      </div>

      {/* Provider Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loadingProviders
          ? [1, 2, 3].map((k) => (
              <div key={k} className="glass-card rounded-xl p-4 animate-pulse h-24" />
            ))
          : providers.map((prov) => {
              const selected = prov.provider === selectedProvider;
              return (
                <button
                  key={prov.provider}
                  type="button"
                  onClick={() => handleProviderChange(prov.provider)}
                  className={`text-left rounded-xl p-4 border transition-all ${
                    selected
                      ? 'bg-blue-600/15 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                      : 'glass-card hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white">{prov.display_name}</span>
                    <span
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                        prov.reachable
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {prov.reachable ? 'Ready' : prov.configured ? 'Unreachable' : 'No Key'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-2 truncate">{prov.status_message}</p>
                </button>
              );
            })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Prompt Form */}
        <form onSubmit={handleSubmit} className="glass-card rounded-xl p-5 xl:col-span-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Provider</label>
              <select
                value={selectedProvider}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="ollama">Ollama (Local)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Model</label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              >
                {(currentProviderInfo?.models || [selectedModel]).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Preset Prompts */}
          <div>
            <p className="text-xs font-medium text-slate-400 mb-2">Quick Demo Prompts</p>
            <div className="flex flex-wrap gap-2">
              {DEMO_PROMPTS.map((demo) => (
                <button
                  key={demo.label}
                  type="button"
                  onClick={() => setPrompt(demo.text)}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-800/80 hover:bg-slate-700 text-cyan-300 border border-slate-700 transition"
                >
                  {demo.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Prompt
            </label>
            <textarea
              rows={6}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter your prompt to test and monitor..."
              className="w-full bg-[#070D19] border border-slate-700 rounded-lg p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              System Instruction (Optional)
            </label>
            <input
              type="text"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="e.g., Answer concisely as a cloud solutions architect"
              className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Temperature</span>
                <span className="font-mono text-cyan-300">{temperature}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Max Tokens</span>
                <span className="font-mono text-cyan-300">{maxTokens}</span>
              </div>
              <input
                type="range"
                min="64"
                max="2048"
                step="64"
                value={maxTokens}
                onChange={(e) => setMaxTokens(e.target.value)}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !prompt.trim()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-slate-950 font-semibold text-sm transition disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running {selectedProvider} ({selectedModel})...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Prompt & Monitor
              </>
            )}
          </button>
        </form>

        {/* Output + Monitoring Card */}
        <div className="xl:col-span-7 space-y-5">
          <div className="glass-card rounded-xl p-5 min-h-[280px] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">AI Response</h3>
              </div>
              {result?.response_text && (
                <button
                  type="button"
                  onClick={copyResponse}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-cyan-300 px-2.5 py-1 rounded bg-slate-800/80"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>

            {submitting && (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                <p className="text-sm text-slate-300">
                  Waiting for <span className="font-mono text-cyan-300">{selectedModel}</span> via{' '}
                  <span className="font-semibold">{selectedProvider}</span>...
                </p>
              </div>
            )}

            {!submitting && transportError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Backend Connection Error</p>
                  <p className="text-xs mt-1 text-rose-300">{transportError}</p>
                </div>
              </div>
            )}

            {!submitting && !transportError && !result && (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-slate-400 space-y-2">
                <Cpu className="w-8 h-8 text-slate-600" />
                <p className="text-sm">Submit a prompt to view live model output and telemetry.</p>
                <p className="text-xs text-slate-500">
                  Tip: Try Ollama first, or test Gemini/OpenAI without keys to observe failure tracking.
                </p>
              </div>
            )}

            {!submitting && result && result.status === 'success' && (
              <div className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap font-normal space-y-1">
                {result.response_text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                  part.startsWith('**') && part.endsWith('**') ? (
                    <strong key={idx} className="font-semibold text-cyan-200">
                      {part.slice(2, -2)}
                    </strong>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
              </div>
            )}

            {!submitting && result && result.status === 'error' && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-rose-300 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Provider Execution Failed ({result.error_type})</span>
                </div>
                <p className="text-xs text-rose-200">{result.error_message}</p>
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1">
                  <Database className="w-3.5 h-3.5 text-cyan-400" />
                  Failure was captured and persisted in MongoDB <code className="font-mono text-cyan-300">call_logs</code>.
                </p>
              </div>
            )}
          </div>

          {/* Telemetry Card */}
          {result && (
            <div className="glass-card rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-white">Captured Request Telemetry</h3>
                  <ProviderBadge provider={result.provider} />
                  <StatusBadge status={result.status} />
                </div>
                <span className="text-xs font-mono text-slate-400">
                  ID: <span className="text-cyan-300">{result.request_id}</span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                  <p className="text-[11px] text-slate-400">Input Tokens</p>
                  <p className="text-lg font-bold font-mono text-white mt-0.5">{result.input_tokens}</p>
                  <p className="text-[10px] text-cyan-300 mt-0.5">
                    {result.tokens_estimated ? 'Estimated' : 'Provider metadata'}
                  </p>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                  <p className="text-[11px] text-slate-400">Output Tokens</p>
                  <p className="text-lg font-bold font-mono text-white mt-0.5">{result.output_tokens}</p>
                  <p className="text-[10px] text-cyan-300 mt-0.5">
                    Total: {result.total_tokens}
                  </p>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-cyan-400" />
                    Latency
                  </p>
                  <p className="text-base sm:text-lg font-bold font-mono text-cyan-300 mt-0.5 whitespace-nowrap">
                    {Math.round(result.latency_ms).toLocaleString()} ms
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{result.model}</p>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Coins className="w-3 h-3 text-amber-400" />
                    Est. API Cost
                  </p>
                  <p className="text-lg font-bold font-mono text-white mt-0.5">
                    {result.is_local_inference ? '$0.00' : `$${result.estimated_cost.toFixed(6)}`}
                  </p>
                  <p className="text-[10px] text-amber-300 mt-0.5">
                    {result.is_local_inference ? 'Local inference' : 'Estimated USD'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-400 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2">
                {result.billing_note}
                {result.tokens_estimated && result.token_estimation_method
                  ? ` • Token estimation method: ${result.token_estimation_method}.`
                  : ''}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
