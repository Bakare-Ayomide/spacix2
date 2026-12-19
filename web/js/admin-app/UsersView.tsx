import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { apiRequest, downloadCsv, fmtDate, fmtDateTime } from './api';
import type { UserRecord } from './types';
import {
  type AdminColumnDef,
  AdminButton,
  AdminDialog,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  ConfirmDialog,
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

interface UserDetailPayload {
  user: UserRecord;
  runs: any[];
  transactions: any[];
  ledger: any[];
  activity: any[];
  analytics: { total_runs: number; credits_spent: number };
}

export function UsersView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [items, setItems] = useState<UserRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Detail modal state
  const [detail, setDetail] = useState<UserDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'Creator', credits: '1000', country: '' });
  const [saving, setSaving] = useState(false);

  // Credit adjust modal state
  const [creditTarget, setCreditTarget] = useState<UserRecord | null>(null);
  const [creditDelta, setCreditDelta] = useState('500');
  const [creditReason, setCreditReason] = useState('Admin support credit adjustment');

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
        search,
        role: roleFilter,
        status: statusFilter,
      });
      const res = await apiRequest<{ items: UserRecord[]; total: number; page: number; pages: number }>(
        `/api/admin/users.php?${qs.toString()}`
      );
      setItems(res.items || []);
      setTotal(res.total || 0);
      setPages(res.pages || 1);
    } catch (err: any) {
      setError(err?.message || 'Failed to query users from MySQL');
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadUsers, 150);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const openDetail = async (u: UserRecord) => {
    setDetailLoading(true);
    setDetail({ user: u, runs: [], transactions: [], ledger: [], activity: [], analytics: { total_runs: 0, credits_spent: 0 } });
    try {
      const res = await apiRequest<UserDetailPayload>(`/api/admin/users.php?id=${encodeURIComponent(u.id)}`);
      setDetail(res);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load user profile details', true);
    } finally {
      setDetailLoading(false);
    }
  };

  const updateUserField = async (id: string, patch: Record<string, any>, successMsg: string) => {
    try {
      await apiRequest('/api/admin/users.php', { method: 'PUT', body: { id, ...patch } });
      onNotify(successMsg);
      await loadUsers();
      if (detail?.user.id === id) {
        const refreshed = await apiRequest<UserDetailPayload>(`/api/admin/users.php?id=${encodeURIComponent(id)}`);
        setDetail(refreshed);
      }
    } catch (err: any) {
      onNotify(err?.message || 'Update failed', true);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/users.php', {
        method: 'POST',
        body: { ...newUser, credits: Number(newUser.credits) || 1000 },
      });
      onNotify(`Created user ${newUser.email}`);
      setCreateOpen(false);
      setNewUser({ name: '', email: '', password: '', role: 'Creator', credits: '1000', country: '' });
      loadUsers();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to create user', true);
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditTarget) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/users.php', {
        method: 'POST',
        body: {
          action: 'adjust_credits',
          user_id: creditTarget.id,
          delta: Number(creditDelta),
          reason: creditReason,
        },
      });
      onNotify(`Adjusted credits for ${creditTarget.name}`);
      setCreditTarget(null);
      loadUsers();
      if (detail?.user.id === creditTarget.id) openDetail(creditTarget);
    } catch (err: any) {
      onNotify(err?.message || 'Credit adjustment failed', true);
    } finally {
      setSaving(false);
    }
  };

  const handleBulk = async (operation: 'suspend' | 'activate' | 'verify') => {
    if (!selectedIds.size) return;
    try {
      await apiRequest('/api/admin/users.php', {
        method: 'POST',
        body: { action: 'bulk', ids: Array.from(selectedIds), operation },
      });
      onNotify(`Bulk action (${operation}) applied`);
      setSelectedIds(new Set());
      loadUsers();
    } catch (err: any) {
      onNotify(err?.message || 'Bulk action failed', true);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/users.php?id=${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      onNotify(`Deleted user ${deleteTarget.email}`);
      if (detail?.user.id === deleteTarget.id) setDetail(null);
      setDeleteTarget(null);
      loadUsers();
    } catch (err: any) {
      onNotify(err?.message || 'Delete failed', true);
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo<AdminColumnDef<UserRecord>[]>(
    () => [
      {
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            checked={items.length > 0 && items.every((u) => selectedIds.has(u.id))}
            onChange={(e) => {
              if (e.target.checked) setSelectedIds(new Set(items.map((u) => u.id)));
              else setSelectedIds(new Set());
            }}
            aria-label="Select all users"
          />
        ),
        enableSorting: false,
        cell: ({ row }) => {
          const id = row.original.id;
          return (
            <input
              type="checkbox"
              checked={selectedIds.has(id)}
              onChange={(e) => {
                const next = new Set(selectedIds);
                if (e.target.checked) next.add(id);
                else next.delete(id);
                setSelectedIds(next);
              }}
              aria-label={`Select ${row.original.email}`}
            />
          );
        },
      },
      {
        accessorKey: 'name',
        header: 'User',
        cell: ({ row }) => {
          const u = row.original;
          return (
            <button type="button" onClick={() => openDetail(u)} className="text-left group cursor-pointer">
              <div className="font-semibold text-white group-hover:text-[#38bdf8] flex items-center gap-1.5">
                {u.name}
                {u.email_verified && <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399]" />}
              </div>
              <div className="text-xs text-[#8f8f9b]">{u.email}</div>
            </button>
          );
        },
      },
      {
        accessorKey: 'role',
        header: 'Role',
        cell: ({ row }) => <span className="text-xs font-medium text-[#d4d4d8]">{row.original.role}</span>,
      },
      {
        accessorKey: 'subscription_tier',
        header: 'Plan',
        cell: ({ row }) => <span className="text-xs uppercase tracking-wide text-[#9898a3]">{row.original.subscription_tier || 'free'}</span>,
      },
      {
        accessorKey: 'credits',
        header: 'Credits',
        cell: ({ row }) => <span className="font-semibold text-white tabular-nums">{row.original.credits.toLocaleString()}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusTag status={row.original.status} />,
      },
      {
        accessorKey: 'created_at',
        header: 'Joined',
        cell: ({ row }) => <span className="text-xs text-[#8f8f9b] tabular-nums">{fmtDate(row.original.created_at)}</span>,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-1">
              <AdminButton size="sm" variant="ghost" title="Inspect profile" onClick={() => openDetail(u)}>
                <Eye className="w-3.5 h-3.5" />
              </AdminButton>
              <AdminButton
                size="sm"
                variant="ghost"
                title="Adjust credits"
                onClick={() => {
                  setCreditTarget(u);
                  setCreditDelta('500');
                }}
              >
                <Coins className="w-3.5 h-3.5 text-[#fbbf24]" />
              </AdminButton>
              <AdminButton
                size="sm"
                variant="ghost"
                title={u.status === 'Active' ? 'Suspend user' : 'Reactivate user'}
                onClick={() =>
                  updateUserField(
                    u.id,
                    { status: u.status === 'Active' ? 'Suspended' : 'Active', suspended_reason: u.status === 'Active' ? 'Suspended by admin' : null },
                    u.status === 'Active' ? `Suspended ${u.email}` : `Reactivated ${u.email}`
                  )
                }
              >
                {u.status === 'Active' ? <UserX className="w-3.5 h-3.5 text-[#f87171]" /> : <UserCheck className="w-3.5 h-3.5 text-[#34d399]" />}
              </AdminButton>
              <AdminButton size="sm" variant="ghost" title="Delete user" onClick={() => setDeleteTarget(u)}>
                <Trash2 className="w-3.5 h-3.5 text-[#f87171]" />
              </AdminButton>
            </div>
          );
        },
      },
    ],
    [items, selectedIds]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">User Management</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5 tabular-nums">
            {total.toLocaleString()} registered accounts in MySQL
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() =>
              downloadCsv(
                `flontmie-users-${new Date().toISOString().slice(0, 10)}.csv`,
                items.map((u) => ({
                  id: u.id,
                  name: u.name,
                  email: u.email,
                  role: u.role,
                  tier: u.subscription_tier,
                  credits: u.credits,
                  status: u.status,
                  country: u.country || u.country_code || '',
                  created_at: u.created_at,
                }))
              )
            }
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </AdminButton>
          <AdminButton size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Create User
          </AdminButton>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-[#111114] border border-[#24242b] rounded-xl p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#787885] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, email, country, or ID..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm outline-none focus:border-[#38bdf8]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-xs outline-none"
          >
            <option value="all">All Roles</option>
            <option value="Creator">Creator</option>
            <option value="Super Admin">Super Admin</option>
            <option value="Admin">Admin</option>
            <option value="Moderator">Moderator</option>
            <option value="Finance Manager">Finance Manager</option>
            <option value="Support Agent">Support Agent</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-xs outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
          <AdminButton size="sm" variant="secondary" onClick={loadUsers} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </AdminButton>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-[#161a24] border border-[#38bdf8]/30 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-white tabular-nums">{selectedIds.size} user(s) selected</span>
          <div className="flex flex-wrap gap-2">
            <AdminButton size="sm" variant="secondary" onClick={() => handleBulk('verify')}>
              Mark Email Verified
            </AdminButton>
            <AdminButton size="sm" variant="secondary" onClick={() => handleBulk('activate')}>
              Reactivate Selected
            </AdminButton>
            <AdminButton size="sm" variant="danger" onClick={() => handleBulk('suspend')}>
              Suspend Selected
            </AdminButton>
          </div>
        </div>
      )}

      {error && <ErrorBanner error={error} onRetry={loadUsers} />}
      {loading && !items.length ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <DataTable data={items} columns={columns} page={page} pages={pages} total={total} onPageChange={setPage} />
      )}

      {/* User Detail Drawer Modal */}
      <AdminDialog
        open={Boolean(detail)}
        onOpenChange={(o) => !o && setDetail(null)}
        title={detail ? detail.user.name : ''}
        description={detail ? `${detail.user.email} · ID: ${detail.user.id}` : ''}
        maxWidth="max-w-3xl"
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
                <div className="text-[11px] text-[#8f8f9b]">Credits</div>
                <div className="text-lg font-bold text-white tabular-nums">{detail.user.credits.toLocaleString()}</div>
              </div>
              <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
                <div className="text-[11px] text-[#8f8f9b]">Total Runs</div>
                <div className="text-lg font-bold text-white tabular-nums">{detail.analytics.total_runs}</div>
              </div>
              <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
                <div className="text-[11px] text-[#8f8f9b]">Credits Spent</div>
                <div className="text-lg font-bold text-white tabular-nums">{detail.analytics.credits_spent}</div>
              </div>
              <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
                <div className="text-[11px] text-[#8f8f9b]">Last Active</div>
                <div className="text-xs font-medium text-white mt-1 tabular-nums">{fmtDateTime(detail.user.last_active_at)}</div>
              </div>
            </div>

            <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] text-[#8f8f9b] mb-1">Role Assignment</label>
                <select
                  value={detail.user.role}
                  onChange={(e) => updateUserField(detail.user.id, { role: e.target.value }, `Updated role to ${e.target.value}`)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#111114] border border-[#2a2a33] text-xs"
                >
                  <option value="Creator">Creator</option>
                  <option value="Super Admin">Super Admin</option>
                  <option value="Admin">Admin</option>
                  <option value="Moderator">Moderator</option>
                  <option value="Finance Manager">Finance Manager</option>
                  <option value="Support Agent">Support Agent</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#8f8f9b] mb-1">Account Status</label>
                <select
                  value={detail.user.status}
                  onChange={(e) => updateUserField(detail.user.id, { status: e.target.value }, `Updated status to ${e.target.value}`)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#111114] border border-[#2a2a33] text-xs"
                >
                  <option value="Active">Active</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              <div className="flex gap-2">
                <AdminButton
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => updateUserField(detail.user.id, { email_verified: !detail.user.email_verified }, 'Updated verification status')}
                >
                  {detail.user.email_verified ? 'Verified' : 'Verify Email'}
                </AdminButton>
                <AdminButton
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setCreditTarget(detail.user);
                    setCreditDelta('500');
                  }}
                >
                  +/- Credits
                </AdminButton>
              </div>
            </div>

            {detailLoading ? (
              <div className="py-6 text-center text-xs text-[#8f8f9b]">Loading user history from MySQL...</div>
            ) : (
              <AdminTabs defaultValue="runs">
                <AdminTabsList>
                  <AdminTabsTrigger value="runs">Generations ({detail.runs.length})</AdminTabsTrigger>
                  <AdminTabsTrigger value="tx">Transactions ({detail.transactions.length})</AdminTabsTrigger>
                  <AdminTabsTrigger value="ledger">Credit Ledger ({detail.ledger.length})</AdminTabsTrigger>
                  <AdminTabsTrigger value="activity">Activity ({detail.activity.length})</AdminTabsTrigger>
                </AdminTabsList>
                <AdminTabsContent value="runs" className="mt-3 max-h-60 overflow-y-auto space-y-1.5">
                  {!detail.runs.length ? (
                    <div className="text-xs text-[#787885] py-4">No generation runs yet.</div>
                  ) : (
                    detail.runs.map((r) => (
                      <div key={r.id} className="p-2.5 rounded-lg bg-[#17171c] border border-[#25252e] flex justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            [{r.type}] {r.model || 'default'} — {r.prompt || '(no prompt)'}
                          </div>
                          <div className="text-[#787885] tabular-nums">{fmtDateTime(r.created_at)} · {r.cost} cr</div>
                        </div>
                        <StatusTag status={r.status} />
                      </div>
                    ))
                  )}
                </AdminTabsContent>
                <AdminTabsContent value="tx" className="mt-3 max-h-60 overflow-y-auto space-y-1.5">
                  {!detail.transactions.length ? (
                    <div className="text-xs text-[#787885] py-4">No transactions recorded.</div>
                  ) : (
                    detail.transactions.map((t) => (
                      <div key={t.id} className="p-2.5 rounded-lg bg-[#17171c] border border-[#25252e] flex justify-between gap-2 text-xs">
                        <div>
                          <div className="font-medium text-white">{t.package_name || t.tx_type}</div>
                          <div className="text-[#787885] tabular-nums">{fmtDateTime(t.created_at)} · {t.amount} ({t.credits} cr)</div>
                        </div>
                        <StatusTag status={t.status} />
                      </div>
                    ))
                  )}
                </AdminTabsContent>
                <AdminTabsContent value="ledger" className="mt-3 max-h-60 overflow-y-auto space-y-1.5">
                  {!detail.ledger.length ? (
                    <div className="text-xs text-[#787885] py-4">No credit ledger entries yet.</div>
                  ) : (
                    detail.ledger.map((l) => (
                      <div key={l.id} className="p-2.5 rounded-lg bg-[#17171c] border border-[#25252e] flex justify-between gap-2 text-xs">
                        <div>
                          <div className="font-medium text-white">{l.reason}</div>
                          <div className="text-[#787885] tabular-nums">{fmtDateTime(l.created_at)} · Balance: {l.balance_after}</div>
                        </div>
                        <span className={`font-semibold tabular-nums ${l.delta >= 0 ? 'text-[#34d399]' : 'text-[#f87171]'}`}>
                          {l.delta >= 0 ? `+${l.delta}` : l.delta}
                        </span>
                      </div>
                    ))
                  )}
                </AdminTabsContent>
                <AdminTabsContent value="activity" className="mt-3 max-h-60 overflow-y-auto space-y-1.5">
                  {!detail.activity.length ? (
                    <div className="text-xs text-[#787885] py-4">No detailed user activity logs yet.</div>
                  ) : (
                    detail.activity.map((a) => (
                      <div key={a.id} className="p-2.5 rounded-lg bg-[#17171c] border border-[#25252e] flex justify-between gap-2 text-xs">
                        <span className="text-white">{a.action} {a.app_id ? `(${a.app_id})` : ''}</span>
                        <span className="text-[#787885] tabular-nums">{fmtDateTime(a.created_at)}</span>
                      </div>
                    ))
                  )}
                </AdminTabsContent>
              </AdminTabs>
            )}
          </div>
        )}
      </AdminDialog>

      {/* Adjust Credits Modal */}
      <AdminDialog
        open={Boolean(creditTarget)}
        onOpenChange={(o) => !o && setCreditTarget(null)}
        title={`Adjust Credits — ${creditTarget?.name || ''}`}
        description={`Current balance: ${creditTarget?.credits.toLocaleString() || 0} credits. All adjustments are recorded in credit_ledger.`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAdjustCredits} className="space-y-3">
          <div>
            <label className="block text-xs text-[#9898a3] mb-1">Credit Delta (positive adds, negative deducts)</label>
            <input
              type="number"
              required
              value={creditDelta}
              onChange={(e) => setCreditDelta(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9898a3] mb-1">Audit Reason</label>
            <input
              type="text"
              required
              value={creditReason}
              onChange={(e) => setCreditReason(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <AdminButton type="button" variant="secondary" onClick={() => setCreditTarget(null)}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Apply Adjustment'}</AdminButton>
          </div>
        </form>
      </AdminDialog>

      {/* Create User Modal */}
      <AdminDialog open={createOpen} onOpenChange={setCreateOpen} title="Create Registered User" maxWidth="max-w-md">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div>
            <label className="block text-xs text-[#9898a3] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9898a3] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9898a3] mb-1">Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[#9898a3] mb-1">Role</label>
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832] text-xs"
              >
                <option value="Creator">Creator</option>
                <option value="Admin">Admin</option>
                <option value="Moderator">Moderator</option>
                <option value="Finance Manager">Finance Manager</option>
                <option value="Support Agent">Support Agent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9898a3] mb-1">Starting Credits</label>
              <input
                type="number"
                value={newUser.credits}
                onChange={(e) => setNewUser({ ...newUser, credits: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <AdminButton type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" disabled={saving}>{saving ? 'Creating...' : 'Create User'}</AdminButton>
          </div>
        </form>
      </AdminDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete User Account"
        message={`Permanently remove ${deleteTarget?.email || 'this user'} and active sessions from MySQL? This action cannot be undone.`}
        confirmLabel="Delete Account"
        loading={saving}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}
