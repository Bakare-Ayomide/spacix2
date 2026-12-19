import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Sliders } from 'lucide-react';
import { apiRequest } from './api';
import { AdminButton, AdminDialog, AdminSwitch, ErrorBanner, LoadingSkeleton, StatusTag } from './ui';

export function StudioFeaturesView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [features, setFeatures] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editFeat, setEditFeat] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<any>('/api/admin/features.php');
      setFeatures(res.features || []);
      setModels(res.models || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load studio feature settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFeature = async (f: any, nextVal: boolean) => {
    try {
      await apiRequest('/api/admin/features.php', {
        method: 'POST',
        body: { ...f, is_enabled: nextVal },
      });
      onNotify(`${f.name} ${nextVal ? 'enabled' : 'disabled'}`);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Update failed', true);
    }
  };

  const saveFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/features.php', {
        method: 'POST',
        body: {
          ...editFeat,
          rate_limit_per_hour: Number(editFeat.rate_limit_per_hour) || 60,
        },
      });
      onNotify(`Saved feature ${editFeat.name}`);
      setEditFeat(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Save failed', true);
    }
  };

  if (loading && !features.length) return <LoadingSkeleton rows={5} />;
  if (error && !features.length) return <ErrorBanner error={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Studio & Feature Management</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Control FLONTMIE creative modules, plan gates, rate limits, and default models</p>
        </div>
        <div className="flex gap-2">
          <AdminButton size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </AdminButton>
          <AdminButton
            size="sm"
            variant="primary"
            onClick={() =>
              setEditFeat({
                feature_key: '',
                name: '',
                category: 'studio',
                description: '',
                is_enabled: true,
                min_plan: 'free',
                default_model: '',
                rate_limit_per_hour: 60,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Feature Gate
          </AdminButton>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {features.map((f) => (
          <div key={f.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#38bdf8]" /> {f.name}
                </div>
                <div className="text-xs text-[#8f8f9b] mt-1">{f.description || f.feature_key}</div>
              </div>
              <AdminSwitch checked={Boolean(f.is_enabled)} onCheckedChange={(v) => toggleFeature(f, v)} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#222229] text-xs">
              <div className="flex flex-wrap gap-3 text-[#9898a3] tabular-nums">
                <span>Min Plan: <strong className="text-white uppercase">{f.min_plan}</strong></span>
                <span>Rate: <strong className="text-white">{f.rate_limit_per_hour}/hr</strong></span>
                <span>Model: <strong className="text-[#38bdf8]">{f.default_model || 'default'}</strong></span>
              </div>
              <AdminButton size="sm" variant="secondary" onClick={() => setEditFeat(f)}>
                Configure
              </AdminButton>
            </div>
          </div>
        ))}
      </div>

      {models.length > 0 && (
        <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24242b] text-xs font-semibold text-white">
            Active Provider Model Bindings
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#141418] text-[#8f8f9b] uppercase">
              <tr>
                <th className="px-4 py-2.5">Display Name</th>
                <th className="px-4 py-2.5">Provider</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Cost</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e24]">
              {models.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-medium text-white">{m.display_name}</td>
                  <td className="px-4 py-2.5 text-[#9898a3]">{m.provider_name || m.provider_id}</td>
                  <td className="px-4 py-2.5 capitalize">{m.category}</td>
                  <td className="px-4 py-2.5 tabular-nums">{m.credit_cost} cr</td>
                  <td className="px-4 py-2.5"><StatusTag status={m.is_enabled ? 'active' : 'disabled'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminDialog open={Boolean(editFeat)} onOpenChange={(o) => !o && setEditFeat(null)} title="Feature Configuration" maxWidth="max-w-md">
        {editFeat && (
          <form onSubmit={saveFeature} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">Feature Name</label>
              <input type="text" required value={editFeat.name} onChange={(e) => setEditFeat({ ...editFeat, name: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Feature Key</label>
              <input type="text" required value={editFeat.feature_key} onChange={(e) => setEditFeat({ ...editFeat, feature_key: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#9898a3] mb-1">Min Plan</label>
                <select value={editFeat.min_plan} onChange={(e) => setEditFeat({ ...editFeat, min_plan: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                  <option value="free">free</option>
                  <option value="creator">creator</option>
                  <option value="pro">pro</option>
                  <option value="enterprise">enterprise</option>
                </select>
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Rate Limit / Hour</label>
                <input type="number" value={editFeat.rate_limit_per_hour} onChange={(e) => setEditFeat({ ...editFeat, rate_limit_per_hour: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Default Model</label>
              <input type="text" value={editFeat.default_model || ''} onChange={(e) => setEditFeat({ ...editFeat, default_model: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setEditFeat(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Save Feature</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>
    </div>
  );
}
