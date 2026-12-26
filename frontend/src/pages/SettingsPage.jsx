import React, { useEffect, useState } from 'react';
import { Cloud, Database, KeyRound, RotateCcw, Save, Shield } from 'lucide-react';
import { api } from '../api/client';
import { ProviderBadge } from '../components/ProviderBadge';

export function SettingsPage() {
  const [settingsData, setSettingsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  const [promptMode, setPromptMode] = useState('preview');
  const [previewLen, setPreviewLen] = useState(240);

  const [pricingProvider, setPricingProvider] = useState('gemini');
  const [pricingModel, setPricingModel] = useState('gemini-2.5-flash');
  const [inputPrice, setInputPrice] = useState('0.30');
  const [outputPrice, setOutputPrice] = useState('2.50');

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      setSettingsData(data);
      setPromptMode(data.monitoring?.prompt_logging_mode || 'preview');
      setPreviewLen(data.monitoring?.prompt_preview_length || 240);

      const firstModel = Object.entries(data.pricing?.providers?.gemini?.models || {}).find(
        ([k]) => k !== 'default'
      );
      if (firstModel) {
        setPricingProvider('gemini');
        setPricingModel(firstModel[0]);
        setInputPrice(String(firstModel[1].input_price_per_1m));
        setOutputPrice(String(firstModel[1].output_price_per_1m));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api.updateMonitoringSettings({
        prompt_logging_mode: promptMode,
        prompt_preview_length: Number(previewLen),
      });
      setMessage({ type: 'success', text: 'Prompt privacy settings saved to MongoDB.' });
      loadSettings();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleSelectPricingTarget = (prov, mod) => {
    setPricingProvider(prov);
    setPricingModel(mod);
    const rates = settingsData?.pricing?.providers?.[prov]?.models?.[mod];
    if (rates) {
      setInputPrice(String(rates.input_price_per_1m));
      setOutputPrice(String(rates.output_price_per_1m));
    }
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api.updatePricing({
        provider: pricingProvider,
        model: pricingModel,
        input_price_per_1m: Number(inputPrice),
        output_price_per_1m: Number(outputPrice),
      });
      setMessage({
        type: 'success',
        text: `Updated configurable pricing for ${pricingProvider}/${pricingModel}.`,
      });
      loadSettings();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleResetPricing = async () => {
    setMessage(null);
    try {
      await api.resetPricing();
      setMessage({ type: 'success', text: 'Pricing rates restored from pricing_config.json defaults.' });
      loadSettings();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  if (loading && !settingsData) {
    return <div className="text-sm text-slate-400">Loading system configuration...</div>;
  }

  const providersStatus = settingsData?.providers || {};
  const pricingProviders = settingsData?.pricing?.providers || {};
  const aws = settingsData?.aws || {};
  const dbInfo = settingsData?.database || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-white">Settings & Configuration</h2>
        <p className="text-sm text-slate-400 mt-1">
          Configure privacy-safe prompt logging, per-model token cost estimation rates, and inspect provider/AWS readiness.
        </p>
      </div>

      {message && (
        <div
          className={`rounded-xl p-3.5 text-xs border ${
            message.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Provider Credential Status (Zero Secrets Exposed) */}
      <div className="glass-card rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">AI Provider Credentials (Server-Side Only)</h3>
        </div>
        <p className="text-xs text-slate-400">
          API keys are never stored in browser state or returned over HTTP. Configure <code className="text-cyan-300 font-mono">GEMINI_API_KEY</code> or <code className="text-cyan-300 font-mono">OPENAI_API_KEY</code> inside <code className="text-cyan-300 font-mono">backend/.env</code> and restart the backend to enable cloud providers.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.entries(providersStatus).map(([name, info]) => (
            <div key={name} className="bg-slate-900/90 border border-slate-800 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <ProviderBadge provider={name} />
                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                    info.configured
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {info.configured ? 'Configured' : 'Not Configured'}
                </span>
              </div>
              <p className="text-xs text-slate-300 font-mono">Default: {info.default_model}</p>
              <p className="text-[11px] text-slate-400">{info.auth_mode}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Prompt Privacy Settings */}
        <form onSubmit={handleSavePrivacy} className="glass-card rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Prompt Privacy & Logging Policy</h3>
          </div>
          <p className="text-xs text-slate-400">
            Control how user prompts are stored in MongoDB <code className="font-mono text-cyan-300">call_logs</code>. SHA-256 hashes and character counts are always captured without exposing secrets.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Logging Mode</label>
              <select
                value={promptMode}
                onChange={(e) => setPromptMode(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="preview">Preview Only (Truncated preview + SHA-256 hash)</option>
                <option value="metadata_only">Metadata Only (SHA-256 hash + length only, no prompt text)</option>
                <option value="full">Full Prompt (Store full prompt text + preview)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Preview Character Limit
              </label>
              <input
                type="number"
                min={32}
                max={2000}
                value={previewLen}
                onChange={(e) => setPreviewLen(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
          >
            <Save className="w-3.5 h-3.5" />
            Save Privacy Settings
          </button>
        </form>

        {/* Pricing Editor */}
        <form onSubmit={handleSavePricing} className="glass-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Configurable Pricing Editor (USD / 1M)</h3>
            <button
              type="button"
              onClick={handleResetPricing}
              className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-cyan-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Formula: <code className="font-mono text-cyan-300">(Input × InputRate + Output × OutputRate) / 1,000,000</code>
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Provider</label>
              <select
                value={pricingProvider}
                onChange={(e) => {
                  const prov = e.target.value;
                  const models = Object.keys(pricingProviders[prov]?.models || {});
                  handleSelectPricingTarget(prov, models[0] || 'default');
                }}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                {Object.keys(pricingProviders).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Model</label>
              <select
                value={pricingModel}
                onChange={(e) => handleSelectPricingTarget(pricingProvider, e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
              >
                {Object.keys(pricingProviders[pricingProvider]?.models || {}).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Input Price ($ / 1M)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={inputPrice}
                onChange={(e) => setInputPrice(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Output Price ($ / 1M)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={outputPrice}
                onChange={(e) => setOutputPrice(e.target.value)}
                className="w-full bg-[#070D19] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition"
          >
            <Save className="w-3.5 h-3.5" />
            Update Model Rate
          </button>
        </form>
      </div>

      {/* Database & AWS Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card rounded-xl p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 mb-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">MongoDB Storage</h3>
          </div>
          <p className="text-slate-400">
            Database: <span className="font-mono text-white">{dbInfo.database_name}</span>
          </p>
          <p className="text-slate-400">
            Collection: <span className="font-mono text-white">{dbInfo.collection_name}</span>
          </p>
          <p className="text-slate-400">
            Environment: <span className="font-mono text-cyan-300">{settingsData?.environment}</span>
          </p>
        </div>

        <div className="glass-card rounded-xl p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 mb-2">
            <Cloud className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-white">AWS Deployment Readiness</h3>
          </div>
          <p className="text-slate-400">
            AWS Region: <span className="font-mono text-white">{aws.region}</span>
          </p>
          <p className="text-slate-400">
            S3 Report Bucket:{' '}
            <span className="font-mono text-cyan-300">
              {aws.s3_bucket_configured ? aws.s3_bucket : 'Not configured (Local export active)'}
            </span>
          </p>
          <p className="text-slate-400">
            CloudWatch JSON Logs:{' '}
            <span className="font-mono text-white">
              {aws.cloudwatch_enabled ? `Enabled (${aws.cloudwatch_log_group})` : 'Standard console mode (ready for CloudWatch)'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
