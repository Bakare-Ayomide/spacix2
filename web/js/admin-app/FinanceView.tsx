import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Coins, CreditCard, Download, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { apiRequest, downloadCsv, fmtCurrency, fmtDateTime } from './api';
import {
  AdminButton,
  AdminDialog,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  ConfirmDialog,
  ErrorBanner,
  LoadingSkeleton,
  StatCard,
  StatusTag,
} from './ui';

export function FinanceView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [pkgModal, setPkgModal] = useState<any>(null);
  const [txModal, setTxModal] = useState<{ user_id: string; package_name: string; amount_cents: string; credits: string; tx_type: string } | null>(null);
  const [refundTarget, setRefundTarget] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(`/api/admin/finance.php?page=${page}&search=${encodeURIComponent(search)}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load finance & credits data');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const handleSavePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/finance.php', {
        method: 'POST',
        body: {
          action: 'save_package',
          ...pkgModal,
          credits: Number(pkgModal.credits),
          price_cents: Math.round(Number(pkgModal.price_usd) * 100),
          bonus_credits: Number(pkgModal.bonus_credits || 0),
        },
      });
      onNotify('Credit package saved');
      setPkgModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Save failed', true);
    }
  };

  const handleRecordTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    try {
      await apiRequest('/api/admin/finance.php', {
        method: 'POST',
        body: {
          action: 'record_transaction',
          user_id: txModal.user_id,
          package_name: txModal.package_name,
          amount_cents: Math.round(Number(txModal.amount_cents) * 100),
          credits: Number(txModal.credits),
          tx_type: txModal.tx_type,
        },
      });
      onNotify('Transaction & credit grant recorded');
      setTxModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Transaction failed', true);
    }
  };

  const handleRefund = async () => {
    if (!refundTarget) return;
    try {
      await apiRequest('/api/admin/finance.php', {
        method: 'POST',
        body: { action: 'refund', transaction_id: refundTarget.id },
      });
      onNotify('Refund processed & credits reconciled');
      setRefundTarget(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Refund failed', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Finance & Credit Management</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Transactions, refunds, credit packages, and audit ledger</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() => downloadCsv(`flontmie-transactions-${new Date().toISOString().slice(0, 10)}.csv`, data.transactions || [])}
          >
            <Download className="w-3.5 h-3.5" /> Export Report
          </AdminButton>
          <AdminButton
            size="sm"
            variant="primary"
            onClick={() => setTxModal({ user_id: '', package_name: 'Manual Credit Grant', amount_cents: '0', credits: '1000', tx_type: 'bonus' })}
          >
            <Plus className="w-3.5 h-3.5" /> Record Grant / Tx
          </AdminButton>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Gross Revenue" value={fmtCurrency(data.summary.gross_usd)} icon={CreditCard} accent="text-[#34d399]" />
        <StatCard label="Total Refunded" value={fmtCurrency(data.summary.refund_usd)} icon={RotateCcw} accent="text-[#f87171]" />
        <StatCard label="Credits Issued" value={Number(data.summary.credits_issued || 0).toLocaleString()} icon={Coins} accent="text-[#fbbf24]" />
        <StatCard label="Transactions" value={data.summary.tx_count} icon={RefreshCw} />
      </div>

      {data.revenue_series?.length > 0 && (
        <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white mb-3">30-Day Revenue vs Refunds</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenue_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e1e26" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#787885' }} />
                <YAxis tick={{ fontSize: 11, fill: '#787885' }} />
                <Tooltip contentStyle={{ background: '#16161b', border: '1px solid #2b2b36', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue ($)" fill="#34d399" radius={[4, 4, 0, 0]} />
                <Bar dataKey="refunds" name="Refunds ($)" fill="#f87171" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <AdminTabs defaultValue="transactions">
        <AdminTabsList>
          <AdminTabsTrigger value="transactions">Transactions ({data.total})</AdminTabsTrigger>
          <AdminTabsTrigger value="packages">Credit Packages ({data.packages.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="ledger">Credit Ledger ({data.ledger.length})</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="transactions" className="mt-4 space-y-3">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl p-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#787885] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search transactions by user email, package, or ID..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm outline-none"
              />
            </div>
          </div>

          <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-x-auto">
            {!data.transactions.length ? (
              <div className="p-8 text-center text-xs text-[#787885]">No transactions recorded in MySQL yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141418] border-b border-[#24242b] text-[#8f8f9b] uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Package / Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e24]">
                  {data.transactions.map((t: any) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{t.user_name || t.user_id || '—'}</div>
                        <div className="text-[#787885]">{t.user_email || ''}</div>
                      </td>
                      <td className="px-4 py-3 text-white">{t.package_name || t.tx_type}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-white">{t.amount || fmtCurrency((t.amount_cents || 0) / 100)}</td>
                      <td className="px-4 py-3 tabular-nums">{t.credits}</td>
                      <td className="px-4 py-3"><StatusTag status={t.status} /></td>
                      <td className="px-4 py-3 tabular-nums text-[#8f8f9b]">{fmtDateTime(t.created_at)}</td>
                      <td className="px-4 py-3">
                        {t.status !== 'Refunded' && t.tx_type !== 'refund' && (
                          <AdminButton size="sm" variant="ghost" onClick={() => setRefundTarget(t)}>
                            Refund
                          </AdminButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="packages" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <AdminButton
              size="sm"
              variant="primary"
              onClick={() => setPkgModal({ name: '', credits: '1000', price_usd: '9.99', bonus_credits: '0', is_active: true })}
            >
              <Plus className="w-3.5 h-3.5" /> Add Credit Package
            </AdminButton>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.packages.map((p: any) => (
              <div key={p.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{p.name}</span>
                    <StatusTag status={p.is_active ? 'active' : 'disabled'} />
                  </div>
                  <div className="text-2xl font-bold text-[#38bdf8] tabular-nums mt-2">
                    {fmtCurrency((p.price_cents || 0) / 100)}
                  </div>
                  <div className="text-xs text-[#8f8f9b] tabular-nums mt-1">
                    {p.credits.toLocaleString()} credits {p.bonus_credits > 0 ? `+ ${p.bonus_credits} bonus` : ''}
                  </div>
                </div>
                <div className="flex gap-2">
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setPkgModal({ ...p, price_usd: ((p.price_cents || 0) / 100).toFixed(2) })}
                  >
                    Edit
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await apiRequest(`/api/admin/finance.php?id=${encodeURIComponent(p.id)}`, { method: 'DELETE' });
                      onNotify('Package deleted');
                      load();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#f87171]" />
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="ledger" className="mt-4">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-x-auto">
            {!data.ledger.length ? (
              <div className="p-8 text-center text-xs text-[#787885]">No credit ledger mutations logged yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141418] border-b border-[#24242b] text-[#8f8f9b] uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Delta</th>
                    <th className="px-4 py-3">Balance After</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e24]">
                  {data.ledger.map((l: any) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 text-white">{l.user_email || l.user_id}</td>
                      <td className={`px-4 py-3 font-semibold tabular-nums ${l.delta >= 0 ? 'text-[#34d399]' : 'text-[#f87171]'}`}>
                        {l.delta >= 0 ? `+${l.delta}` : l.delta}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-white">{l.balance_after}</td>
                      <td className="px-4 py-3 text-[#d4d4d8]">{l.reason}</td>
                      <td className="px-4 py-3 tabular-nums text-[#8f8f9b]">{fmtDateTime(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </AdminTabsContent>
      </AdminTabs>

      {/* Package Modal */}
      <AdminDialog open={Boolean(pkgModal)} onOpenChange={(o) => !o && setPkgModal(null)} title="Credit Package" maxWidth="max-w-md">
        {pkgModal && (
          <form onSubmit={handleSavePkg} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">Package Name</label>
              <input
                type="text"
                required
                value={pkgModal.name}
                onChange={(e) => setPkgModal({ ...pkgModal, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[#9898a3] mb-1">Credits</label>
                <input
                  type="number"
                  required
                  value={pkgModal.credits}
                  onChange={(e) => setPkgModal({ ...pkgModal, credits: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Bonus</label>
                <input
                  type="number"
                  value={pkgModal.bonus_credits}
                  onChange={(e) => setPkgModal({ ...pkgModal, bonus_credits: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Price (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={pkgModal.price_usd}
                  onChange={(e) => setPkgModal({ ...pkgModal, price_usd: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setPkgModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Save Package</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>

      {/* Manual Transaction Modal */}
      <AdminDialog open={Boolean(txModal)} onOpenChange={(o) => !o && setTxModal(null)} title="Record Transaction / Grant" maxWidth="max-w-md">
        {txModal && (
          <form onSubmit={handleRecordTx} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">Target User ID (e.g. u_admin or user ID)</label>
              <input
                type="text"
                required
                value={txModal.user_id}
                onChange={(e) => setTxModal({ ...txModal, user_id: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Description / Package Name</label>
              <input
                type="text"
                required
                value={txModal.package_name}
                onChange={(e) => setTxModal({ ...txModal, package_name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9898a3] mb-1">Amount (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  value={txModal.amount_cents}
                  onChange={(e) => setTxModal({ ...txModal, amount_cents: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Credits Delta</label>
                <input
                  type="number"
                  required
                  value={txModal.credits}
                  onChange={(e) => setTxModal({ ...txModal, credits: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setTxModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Record & Apply</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>

      <ConfirmDialog
        open={Boolean(refundTarget)}
        onOpenChange={(o) => !o && setRefundTarget(null)}
        title="Process Refund"
        message={`Refund transaction ${refundTarget?.id || ''} and deduct ${refundTarget?.credits || 0} associated credits from the user's balance?`}
        confirmLabel="Confirm Refund"
        onConfirm={handleRefund}
      />
    </div>
  );
}
