import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, KeyRound, Plus, RefreshCw, Settings2, Trash2, Zap } from 'lucide-react';
import { apiRequest, fmtDateTime } from './api';
import type { ProviderModelRecord, ProviderRecord } from './types';
import {
  AdminButton,
  AdminDialog,
  AdminSwitch,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  ConfirmDialog,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

export function ProvidersView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [models, setModels] = useState<ProviderModelRecord[]>([]);
  const [usageLogs, setUsageLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  // Add/Edit Provider Modal
  const [editModal, setEditModal] = useState<Partial<ProviderRecord> & { api_key?: string; modelsText?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Model pricing modal
  const [modelModal, setModelModal] = useState<{
    id?: string;
    provider_id: string;
    model_key: string;
    display_name: string;
    category: string;
    credit_cost: string;
    is_enabled: boolean;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ProviderRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        providers: ProviderRecord[];
        provider_models: ProviderModelRecord[];
        usage_logs: any[];
      }>('/api/admin/providers.php');
      setProviders(res.providers || []);
      setModels(res.provider_models || []);
      setUsageLogs(res.usage_logs || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load AI providers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleTest = async (p: ProviderRecord) => {
    setTestingId(p.id);
    try {
      const res = await apiRequest<any>('/api/admin/providers.php', {
        method: 'POST',
        body: { action: 'test', id: p.id },
      });
      onNotify(`${p.name}: ${res.health_status} (${res.latency_ms} ms, HTTP ${res.http_code})`);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Connection test failed', true);
    } finally {
      setTestingId(null);
    }
  };

  const handleToggle = async (p: ProviderRecord, enabled: boolean) => {
    try {
      await apiRequest('/api/admin/providers.php', {
        method: 'POST',
        body: { id: p.id, name: p.name, base_url: p.base_url, is_enabled: enabled },
      });
      onNotify(`${p.name} ${enabled ? 'enabled' : 'disabled'}`);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update provider', true);
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    setSaving(true);
    try {
      const modelsArr = (editModal.modelsText ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await apiRequest('/api/admin/providers.php', {
        method: 'POST',
        body: {
          id: editModal.id || undefined,
          name: editModal.name,
          slug: editModal.slug,
          provider_type: editModal.provider_type || 'multimodal',
          base_url: editModal.base_url,
          auth_header: editModal.auth_header || 'Authorization',
          auth_prefix: editModal.auth_prefix ?? 'Bearer ',
          health_check_path: editModal.health_check_path || '',
          fallback_provider_id: editModal.fallback_provider_id || null,
          priority: Number(editModal.priority ?? 10),
          is_enabled: editModal.is_enabled ?? true,
          models: modelsArr,
          api_key: editModal.api_key || undefined,
        },
      });
      onNotify(`Saved provider ${editModal.name}`);
      setEditModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save provider', true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelModal) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/providers.php', {
        method: 'POST',
        body: {
          action: 'save_model',
          id: modelModal.id,
          provider_id: modelModal.provider_id,
          model_key: modelModal.model_key,
          display_name: modelModal.display_name,
          category: modelModal.category,
          credit_cost: Number(modelModal.credit_cost) || 5,
          is_enabled: modelModal.is_enabled,
        },
      });
      onNotify(`Saved model ${modelModal.display_name}`);
      setModelModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save model', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/providers.php?id=${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      onNotify(`Removed provider ${deleteTarget.name}`);
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Delete failed', true);
    }
  };

  if (loading && !providers.length) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">AI Provider Management</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">
            Encrypted API keys (AES-256-CBC server-side), fallback routing, health checks, and model credit costs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AdminButton size="sm" variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </AdminButton>
          <AdminButton
            size="sm"
            variant="primary"
            onClick={() =>
              setEditModal({
                name: '',
                provider_type: 'multimodal',
                base_url: 'https://',
                auth_header: 'Authorization',
                auth_prefix: 'Bearer ',
                health_check_path: '',
                priority: 10,
                is_enabled: true,
                modelsText: '',
                api_key: '',
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Custom Provider
          </AdminButton>
        </div>
      </div>

      {error && <ErrorBanner error={error} onRetry={load} />}

      <AdminTabs defaultValue="gateways">
        <AdminTabsList>
          <AdminTabsTrigger value="gateways">Providers ({providers.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="models">Model Routing & Credits ({models.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="logs">Usage & Error Telemetry ({usageLogs.length})</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="gateways" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {providers.map((p) => (
              <div key={p.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-[#18181f] border border-[#292935] text-[#38bdf8]">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-white flex items-center gap-2">
                        {p.name}
                        <span className="text-[11px] font-normal text-[#787885]">#{p.priority}</span>
                      </div>
                      <div className="text-xs text-[#8f8f9b] capitalize">
                        {p.provider_type} · {p.base_url}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusTag status={p.health_status} />
                    <AdminSwitch checked={p.is_enabled} onCheckedChange={(v) => handleToggle(p, v)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs bg-[#15151a] border border-[#22222b] rounded-lg p-3">
                  <div>
                    <div className="text-[#787885]">API Key</div>
                    <div className="font-mono text-[11px] text-white mt-0.5 flex items-center gap-1">
                      <KeyRound className="w-3 h-3 text-[#38bdf8]" />
                      {p.has_api_key ? p.masked_api_key : 'Not configured'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#787885]">Latency / Reqs</div>
                    <div className="text-white mt-0.5 tabular-nums">
                      {p.last_latency_ms !== null ? `${p.last_latency_ms} ms` : '—'} · {p.total_requests} reqs
                    </div>
                  </div>
                  <div>
                    <div className="text-[#787885]">Fallback</div>
                    <div className="text-white mt-0.5">{p.fallback_provider_id || 'None'}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-[#787885] truncate max-w-xs">
                    Models: {p.models?.length ? p.models.join(', ') : 'None listed'}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <AdminButton
                      size="sm"
                      variant="secondary"
                      disabled={testingId === p.id}
                      onClick={() => handleTest(p)}
                    >
                      <Zap className="w-3.5 h-3.5 text-[#34d399]" />
                      {testingId === p.id ? 'Testing...' : 'Test'}
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setEditModal({
                          ...p,
                          modelsText: (p.models || []).join(', '),
                          api_key: '',
                        })
                      }
                    >
                      <Settings2 className="w-3.5 h-3.5" /> Configure
                    </AdminButton>
                    {!['runware', 'fal', 'openrouter', 'higgsfield'].includes(p.id) && (
                      <AdminButton size="sm" variant="ghost" onClick={() => setDeleteTarget(p)}>
                        <Trash2 className="w-3.5 h-3.5 text-[#f87171]" />
                      </AdminButton>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="models" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <AdminButton
              size="sm"
              variant="primary"
              onClick={() =>
                setModelModal({
                  provider_id: providers[0]?.id || 'runware',
                  model_key: '',
                  display_name: '',
                  category: 'image',
                  credit_cost: '5',
                  is_enabled: true,
                })
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Model Override
            </AdminButton>
          </div>
          {!models.length ? (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl p-8 text-center text-xs text-[#8f8f9b]">
              No explicit model pricing overrides saved yet. Add a model override to customize credit pricing per model.
            </div>
          ) : (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141418] border-b border-[#24242b] text-[#8f8f9b] uppercase">
                  <tr>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e24]">
                  {models.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-medium text-white">
                        {m.display_name} <span className="text-[#787885] font-mono">({m.model_key})</span>
                      </td>
                      <td className="px-4 py-3 text-[#d4d4d8]">{m.provider_id}</td>
                      <td className="px-4 py-3 capitalize text-[#38bdf8]">{m.category}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-white">{m.credit_cost} cr</td>
                      <td className="px-4 py-3">
                        <StatusTag status={m.is_enabled ? 'active' : 'disabled'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminTabsContent>

        <AdminTabsContent value="logs" className="mt-4">
          {!usageLogs.length ? (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl p-8 text-center text-xs text-[#8f8f9b]">
              No provider health checks or usage logs recorded yet. Click "Test" on any provider to run a live check.
            </div>
          ) : (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
              {usageLogs.map((l) => (
                <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-white flex items-center gap-2">
                      <Activity className="w-3.5 h-3.5 text-[#38bdf8]" />
                      {l.provider_id} · {l.model_key || 'call'}
                    </div>
                    <div className="text-[#787885] mt-0.5">
                      {l.error_message || `HTTP ${l.status_code}`} · {fmtDateTime(l.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-[#9898a3]">{l.latency_ms} ms</span>
                    <StatusTag status={l.is_error ? 'failed' : 'healthy'} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminTabsContent>
      </AdminTabs>

      {/* Edit/Add Provider Modal */}
      <AdminDialog
        open={Boolean(editModal)}
        onOpenChange={(o) => !o && setEditModal(null)}
        title={editModal?.id ? `Configure ${editModal.name}` : 'Add Custom AI Provider'}
        description="API keys are encrypted server-side using AES-256-CBC and are never returned in plaintext."
        maxWidth="max-w-xl"
      >
        {editModal && (
          <form onSubmit={handleSaveProvider} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#9898a3] mb-1">Provider Name</label>
                <input
                  type="text"
                  required
                  value={editModal.name || ''}
                  onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Category</label>
                <select
                  value={editModal.provider_type || 'multimodal'}
                  onChange={(e) => setEditModal({ ...editModal, provider_type: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
                >
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio / Voice</option>
                  <option value="llm">LLM Gateway</option>
                  <option value="multimodal">Multimodal</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Base URL</label>
              <input
                type="url"
                required
                value={editModal.base_url || ''}
                onChange={(e) => setEditModal({ ...editModal, base_url: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
              />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">
                Secret API Key {editModal.has_api_key ? `(Current: ${editModal.masked_api_key} — leave blank to keep)` : ''}
              </label>
              <input
                type="password"
                value={editModal.api_key || ''}
                onChange={(e) => setEditModal({ ...editModal, api_key: e.target.value })}
                placeholder="Enter new API key to encrypt & store"
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[#9898a3] mb-1">Auth Header</label>
                <input
                  type="text"
                  value={editModal.auth_header || 'Authorization'}
                  onChange={(e) => setEditModal({ ...editModal, auth_header: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Auth Prefix</label>
                <input
                  type="text"
                  value={editModal.auth_prefix ?? 'Bearer '}
                  onChange={(e) => setEditModal({ ...editModal, auth_prefix: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Health Path</label>
                <input
                  type="text"
                  value={editModal.health_check_path || ''}
                  onChange={(e) => setEditModal({ ...editModal, health_check_path: e.target.value })}
                  placeholder="/models"
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9898a3] mb-1">Routing Priority (1 = highest)</label>
                <input
                  type="number"
                  value={editModal.priority ?? 10}
                  onChange={(e) => setEditModal({ ...editModal, priority: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Fallback Provider</label>
                <select
                  value={editModal.fallback_provider_id || ''}
                  onChange={(e) => setEditModal({ ...editModal, fallback_provider_id: e.target.value || null })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
                >
                  <option value="">None</option>
                  {providers
                    .filter((x) => x.id !== editModal.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>{x.name}</option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Supported Models (comma-separated)</label>
              <input
                type="text"
                value={editModal.modelsText || ''}
                onChange={(e) => setEditModal({ ...editModal, modelsText: e.target.value })}
                placeholder="flux-pro, kling-v1.6"
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setEditModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Provider'}</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>

      {/* Model Pricing Modal */}
      <AdminDialog open={Boolean(modelModal)} onOpenChange={(o) => !o && setModelModal(null)} title="Configure Provider Model" maxWidth="max-w-md">
        {modelModal && (
          <form onSubmit={handleSaveModel} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">Provider</label>
              <select
                value={modelModal.provider_id}
                onChange={(e) => setModelModal({ ...modelModal, provider_id: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Model Identifier Key</label>
              <input
                type="text"
                required
                value={modelModal.model_key}
                onChange={(e) => setModelModal({ ...modelModal, model_key: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Display Name</label>
              <input
                type="text"
                required
                value={modelModal.display_name}
                onChange={(e) => setModelModal({ ...modelModal, display_name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9898a3] mb-1">Category</label>
                <select
                  value={modelModal.category}
                  onChange={(e) => setModelModal({ ...modelModal, category: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
                >
                  <option value="image">image</option>
                  <option value="video">video</option>
                  <option value="audio">audio</option>
                  <option value="llm">llm</option>
                </select>
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Credit Cost</label>
                <input
                  type="number"
                  required
                  value={modelModal.credit_cost}
                  onChange={(e) => setModelModal({ ...modelModal, credit_cost: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setModelModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Model'}</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Custom Provider"
        message={`Remove ${deleteTarget?.name || ''} and its encrypted configuration from MySQL?`}
        confirmLabel="Delete Provider"
        onConfirm={handleDelete}
      />
    </div>
  );
}
