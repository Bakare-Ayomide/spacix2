import React, { useCallback, useEffect, useState } from 'react';
import { Layers, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { apiRequest, fmtCurrency, fmtDate } from './api';
import {
  AdminButton,
  AdminDialog,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

export function PlansView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planModal, setPlanModal] = useState<any>(null);
  const [assignModal, setAssignModal] = useState<{ user_id: string; plan_id: string; billing_cycle: string; status: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/api/admin/plans.php');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load subscription plans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/plans.php', {
        method: 'POST',
        body: {
          action: 'save_plan',
          id: planModal.id,
          name: planModal.name,
          slug: planModal.slug,
          price_monthly_cents: Math.round(Number(planModal.monthly_usd) * 100),
          price_yearly_cents: Math.round(Number(planModal.yearly_usd) * 100),
          monthly_credits: Number(planModal.monthly_credits),
          max_concurrent_jobs: Number(planModal.max_concurrent_jobs),
          trial_days: Number(planModal.trial_days || 0),
          features: String(planModal.featuresText || '')
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          is_active: planModal.is_active,
        },
      });
      onNotify(`Saved plan ${planModal.name}`);
      setPlanModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Save plan failed', true);
    }
  };

  const handleAssignSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    try {
      await apiRequest('/api/admin/plans.php', {
        method: 'POST',
        body: { action: 'assign_subscription', ...assignModal, auto_renew: true },
      });
      onNotify('Assigned subscription to user');
      setAssignModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Assignment failed', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Subscriptions & Plans</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Configure pricing tiers, concurrency quotas, trials, and user memberships</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminButton size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </AdminButton>
          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() => setAssignModal({ user_id: '', plan_id: data.plans[0]?.id || 'plan_pro', billing_cycle: 'monthly', status: 'active' })}
          >
            <Users className="w-3.5 h-3.5" /> Assign Plan
          </AdminButton>
          <AdminButton
            size="sm"
            variant="primary"
            onClick={() =>
              setPlanModal({
                name: '',
                slug: '',
                monthly_usd: '29',
                yearly_usd: '290',
                monthly_credits: '10000',
                max_concurrent_jobs: '4',
                trial_days: '7',
                featuresText: 'Priority queue\n4K Studio Exports',
                is_active: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Plan
          </AdminButton>
        </div>
      </div>

      {/* Tier distribution summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {data.tier_distribution.map((td: any) => (
          <div key={td.tier} className="bg-[#111114] border border-[#24242b] rounded-xl p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#8f8f9b]">{td.tier} Tier</div>
            <div className="text-xl font-bold text-white tabular-nums mt-1">{td.users_count} users</div>
          </div>
        ))}
      </div>

      <AdminTabs defaultValue="plans">
        <AdminTabsList>
          <AdminTabsTrigger value="plans">Plans ({data.plans.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="subscriptions">User Subscriptions ({data.subscriptions.length})</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="plans" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {data.plans.map((p: any) => (
              <div key={p.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#38bdf8]" /> {p.name}
                    </span>
                    <StatusTag status={p.is_active ? 'active' : 'disabled'} />
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums">
                    {fmtCurrency((p.price_monthly_cents || 0) / 100)}
                    <span className="text-xs font-normal text-[#787885]">/mo</span>
                  </div>
                  <div className="text-xs text-[#9898a3] space-y-1 tabular-nums">
                    <div>{Number(p.monthly_credits).toLocaleString()} credits / month</div>
                    <div>Max {p.max_concurrent_jobs} concurrent jobs</div>
                    <div>{p.trial_days > 0 ? `${p.trial_days}-day free trial` : 'No trial'}</div>
                  </div>
                  <ul className="space-y-1 text-[11px] text-[#c4c4cc] pt-2 border-t border-[#222229]">
                    {(p.features || []).map((f: string, idx: number) => (
                      <li key={idx}>• {f}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex gap-2">
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() =>
                      setPlanModal({
                        ...p,
                        monthly_usd: ((p.price_monthly_cents || 0) / 100).toFixed(2),
                        yearly_usd: ((p.price_yearly_cents || 0) / 100).toFixed(2),
                        featuresText: (p.features || []).join('\n'),
                      })
                    }
                  >
                    Edit Plan
                  </AdminButton>
                  {p.id !== 'plan_free' && (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await apiRequest(`/api/admin/plans.php?id=${encodeURIComponent(p.id)}`, { method: 'DELETE' });
                        onNotify('Plan deleted');
                        load();
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#f87171]" />
                    </AdminButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="subscriptions" className="mt-4">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-x-auto">
            {!data.subscriptions.length ? (
              <div className="p-8 text-center text-xs text-[#787885]">
                No explicit subscription rows created yet. Use "Assign Plan" to assign a subscription or trial to a user.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141418] border-b border-[#24242b] text-[#8f8f9b] uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Cycle</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Renewal</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e24]">
                  {data.subscriptions.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{s.user_name || s.user_id}</div>
                        <div className="text-[#787885]">{s.user_email}</div>
                      </td>
                      <td className="px-4 py-3 text-white">{s.plan_name || s.plan_id}</td>
                      <td className="px-4 py-3 capitalize text-[#9898a3]">{s.billing_cycle}</td>
                      <td className="px-4 py-3"><StatusTag status={s.status} /></td>
                      <td className="px-4 py-3 tabular-nums text-[#8f8f9b]">{fmtDate(s.current_period_end)}</td>
                      <td className="px-4 py-3">
                        <AdminButton
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            const nextStatus = s.status === 'cancelled' ? 'active' : 'cancelled';
                            await apiRequest('/api/admin/plans.php', {
                              method: 'POST',
                              body: { action: 'update_subscription_status', id: s.id, status: nextStatus },
                            });
                            onNotify(`Subscription ${nextStatus}`);
                            load();
                          }}
                        >
                          {s.status === 'cancelled' ? 'Reactivate' : 'Cancel'}
                        </AdminButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </AdminTabsContent>
      </AdminTabs>

      {/* Save Plan Modal */}
      <AdminDialog open={Boolean(planModal)} onOpenChange={(o) => !o && setPlanModal(null)} title="Subscription Plan" maxWidth="max-w-lg">
        {planModal && (
          <form onSubmit={handleSavePlan} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9898a3] mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={planModal.name}
                  onChange={(e) => setPlanModal({ ...planModal, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Slug</label>
                <input
                  type="text"
                  required
                  value={planModal.slug}
                  onChange={(e) => setPlanModal({ ...planModal, slug: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[#9898a3] mb-1">Monthly $</label>
                <input type="number" step="0.01" value={planModal.monthly_usd} onChange={(e) => setPlanModal({ ...planModal, monthly_usd: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Yearly $</label>
                <input type="number" step="0.01" value={planModal.yearly_usd} onChange={(e) => setPlanModal({ ...planModal, yearly_usd: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Credits/mo</label>
                <input type="number" value={planModal.monthly_credits} onChange={(e) => setPlanModal({ ...planModal, monthly_credits: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Concurrency</label>
                <input type="number" value={planModal.max_concurrent_jobs} onChange={(e) => setPlanModal({ ...planModal, max_concurrent_jobs: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Features (one per line)</label>
              <textarea
                rows={4}
                value={planModal.featuresText}
                onChange={(e) => setPlanModal({ ...planModal, featuresText: e.target.value })}
                className="w-full p-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setPlanModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Save Plan</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>

      {/* Assign Subscription Modal */}
      <AdminDialog open={Boolean(assignModal)} onOpenChange={(o) => !o && setAssignModal(null)} title="Assign Subscription" maxWidth="max-w-md">
        {assignModal && (
          <form onSubmit={handleAssignSub} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">User ID</label>
              <input
                type="text"
                required
                value={assignModal.user_id}
                onChange={(e) => setAssignModal({ ...assignModal, user_id: e.target.value })}
                placeholder="u_..."
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Plan</label>
              <select value={assignModal.plan_id} onChange={(e) => setAssignModal({ ...assignModal, plan_id: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                {data.plans.map((p: any) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#9898a3] mb-1">Cycle</label>
                <select value={assignModal.billing_cycle} onChange={(e) => setAssignModal({ ...assignModal, billing_cycle: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Status</label>
                <select value={assignModal.status} onChange={(e) => setAssignModal({ ...assignModal, status: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                  <option value="active">Active</option>
                  <option value="trialing">Trialing</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setAssignModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Assign Plan</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>
    </div>
  );
}
