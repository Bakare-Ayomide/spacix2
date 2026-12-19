import React, { useCallback, useEffect, useState } from 'react';
import { Database, Download, Key, Lock, Plus, RefreshCw, Shield, Terminal } from 'lucide-react';
import { apiRequest, downloadJson, fmtDateTime } from './api';
import {
  AdminButton,
  AdminDialog,
  AdminSwitch,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

const ALL_MODULES = [
  'overview',
  'users',
  'generations',
  'providers',
  'finance',
  'plans',
  'studio',
  'moderation',
  'notifications',
  'support',
  'security',
  'system',
];

export function SecurityView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleModal, setRoleModal] = useState<{ id?: string; name: string; description: string; permissions: string[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/api/admin/security.php');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load security & access control');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModal) return;
    try {
      await apiRequest('/api/admin/security.php', {
        method: 'POST',
        body: { action: 'save_role', ...roleModal },
      });
      onNotify(`Saved role ${roleModal.name}`);
      setRoleModal(null);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Role save failed', true);
    }
  };

  const revokeSession = async (tokenId: string) => {
    try {
      await apiRequest('/api/admin/security.php', {
        method: 'POST',
        body: { action: 'revoke_session', token_id: tokenId },
      });
      onNotify('Session revoked');
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to revoke session', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Security & Access Control</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">RBAC permission matrix, admin accounts, active sessions, and immutable audit trail</p>
        </div>
        <div className="flex gap-2">
          <AdminButton size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </AdminButton>
          <AdminButton
            size="sm"
            variant="primary"
            onClick={() => setRoleModal({ name: '', description: '', permissions: ['overview', 'support'] })}
          >
            <Plus className="w-3.5 h-3.5" /> Create Role
          </AdminButton>
        </div>
      </div>

      <AdminTabs defaultValue="roles">
        <AdminTabsList>
          <AdminTabsTrigger value="roles">RBAC Roles ({data.roles.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="admins">Admin Accounts ({data.admins.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="sessions">Active Sessions ({data.sessions.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="audit">Audit Logs ({data.audit_logs.length})</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="roles" className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.roles.map((r: any) => (
            <div key={r.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-white flex items-center gap-2 text-sm">
                  <Shield className="w-4 h-4 text-[#38bdf8]" /> {r.name}
                </div>
                <AdminButton size="sm" variant="secondary" onClick={() => setRoleModal({ ...r })}>
                  Edit Permissions
                </AdminButton>
              </div>
              <div className="text-[#8f8f9b]">{r.description}</div>
              <div className="text-[#d4d4d8] pt-1">
                Modules: {(r.permissions || []).includes('*') ? 'All Modules (*)' : (r.permissions || []).join(', ')}
              </div>
            </div>
          ))}
        </AdminTabsContent>

        <AdminTabsContent value="admins" className="mt-4">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141418] border-b border-[#24242b] text-[#8f8f9b] uppercase">
                <tr>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e24]">
                {data.admins.map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{a.name}</div>
                      <div className="text-[#787885]">{a.email}</div>
                    </td>
                    <td className="px-4 py-3 text-white">{a.role}</td>
                    <td className="px-4 py-3"><StatusTag status={a.status} /></td>
                    <td className="px-4 py-3 tabular-nums text-[#8f8f9b]">{fmtDateTime(a.last_active_at || a.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="sessions" className="mt-4">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
            {data.sessions.map((s: any) => (
              <div key={s.token_id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-white flex items-center gap-2">
                    <Key className="w-3.5 h-3.5 text-[#38bdf8]" /> {s.user_email} ({s.role})
                    {s.is_current && <span className="text-[11px] text-[#34d399]">(Current Session)</span>}
                  </div>
                  <div className="text-[#787885] mt-0.5 tabular-nums">
                    IP: {s.ip_address || 'Unknown'} · Token: {s.token_preview} · Last seen: {fmtDateTime(s.last_seen_at || s.created_at)}
                  </div>
                </div>
                {!s.is_current && (
                  <AdminButton size="sm" variant="danger" onClick={() => revokeSession(s.token_id)}>
                    Revoke Session
                  </AdminButton>
                )}
              </div>
            ))}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="audit" className="mt-4">
          <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
            {!data.audit_logs.length ? (
              <div className="p-8 text-center text-xs text-[#787885]">No admin actions recorded yet.</div>
            ) : (
              data.audit_logs.map((l: any) => (
                <div key={l.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-white">{l.action}</div>
                    <div className="text-[#787885]">
                      {l.admin_email} · {l.target_type || ''} {l.target_id || ''} · IP {l.ip_address || '—'}
                    </div>
                  </div>
                  <div className="text-[#8f8f9b] tabular-nums">{fmtDateTime(l.created_at)}</div>
                </div>
              ))
            )}
          </div>
        </AdminTabsContent>
      </AdminTabs>

      <AdminDialog open={Boolean(roleModal)} onOpenChange={(o) => !o && setRoleModal(null)} title="Role Permissions Matrix" maxWidth="max-w-md">
        {roleModal && (
          <form onSubmit={saveRole} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9898a3] mb-1">Role Name</label>
              <input type="text" required value={roleModal.name} onChange={(e) => setRoleModal({ ...roleModal, name: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Description</label>
              <input type="text" value={roleModal.description} onChange={(e) => setRoleModal({ ...roleModal, description: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1.5">Allowed Admin Modules</label>
              <div className="grid grid-cols-2 gap-1.5 bg-[#17171c] border border-[#282832] rounded-lg p-3">
                {ALL_MODULES.map((mod) => {
                  const has = roleModal.permissions.includes('*') || roleModal.permissions.includes(mod);
                  return (
                    <label key={mod} className="flex items-center gap-2 cursor-pointer capitalize">
                      <input
                        type="checkbox"
                        checked={has}
                        disabled={roleModal.permissions.includes('*')}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? Array.from(new Set([...roleModal.permissions, mod]))
                            : roleModal.permissions.filter((p) => p !== mod);
                          setRoleModal({ ...roleModal, permissions: next });
                        }}
                      />
                      {mod}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <AdminButton type="button" variant="secondary" onClick={() => setRoleModal(null)}>Cancel</AdminButton>
              <AdminButton type="submit" variant="primary">Save Role</AdminButton>
            </div>
          </form>
        )}
      </AdminDialog>
    </div>
  );
}

export function SystemView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<any>('/api/admin/system.php');
      setData(res);
      setSettings(res.settings || {});
    } catch (err: any) {
      setError(err?.message || 'Failed to load system & database diagnostics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    try {
      await apiRequest('/api/admin/system.php', { method: 'POST', body: settings });
      onNotify('System configuration saved to MySQL');
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Save failed', true);
    }
  };

  const exportBackup = async () => {
    try {
      const dump = await apiRequest('/api/admin/system.php?action=export_backup');
      downloadJson(`flontmie-db-backup-${new Date().toISOString().slice(0, 10)}.json`, dump);
      onNotify('Sanitized database backup downloaded');
    } catch (err: any) {
      onNotify(err?.message || 'Backup export failed', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">System Settings & Database</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">
            MySQL {data.mysql_version} · PHP {data.php_version} · Host {data.db_host}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminButton size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </AdminButton>
          <AdminButton size="sm" variant="primary" onClick={exportBackup}>
            <Download className="w-3.5 h-3.5" /> Export Backup JSON
          </AdminButton>
        </div>
      </div>

      {/* Platform Config Form */}
      <form onSubmit={saveSettings} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-sm text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#fbbf24]" /> Maintenance Mode & Platform Controls
            </div>
            <div className="text-[#8f8f9b]">Persisted in MySQL settings table</div>
          </div>
          <AdminSwitch
            checked={settings.maintenance_mode === '1' || settings.maintenance_mode === 'true'}
            onCheckedChange={(v) => setSettings({ ...settings, maintenance_mode: v ? '1' : '0' })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[#9898a3] mb-1">Max Upload Size (MB)</label>
            <input
              type="number"
              value={settings.max_upload_mb || '50'}
              onChange={(e) => setSettings({ ...settings, max_upload_mb: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
            />
          </div>
          <div>
            <label className="block text-[#9898a3] mb-1">Default Signup Credits</label>
            <input
              type="number"
              value={settings.default_signup_credits || '1000'}
              onChange={(e) => setSettings({ ...settings, default_signup_credits: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]"
            />
          </div>
          <div>
            <label className="block text-[#9898a3] mb-1">Storage Provider</label>
            <select
              value={settings.storage_provider || 'local_cpanel'}
              onChange={(e) => setSettings({ ...settings, storage_provider: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
            >
              <option value="local_cpanel">Local cPanel / CDN</option>
              <option value="s3">Amazon S3 Compatible</option>
              <option value="r2">Cloudflare R2</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <AdminButton type="submit" variant="primary">Save System Settings</AdminButton>
        </div>
      </form>

      {/* Schema Migrations & Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24242b] text-xs font-semibold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-[#38bdf8]" /> MySQL Tables ({data.tables.length})
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141418] text-[#8f8f9b] uppercase">
                <tr>
                  <th className="px-4 py-2">Table</th>
                  <th className="px-4 py-2">Rows</th>
                  <th className="px-4 py-2">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e24]">
                {data.tables.map((t: any) => (
                  <tr key={t.table_name}>
                    <td className="px-4 py-2 font-mono text-white">{t.table_name}</td>
                    <td className="px-4 py-2 tabular-nums text-[#d4d4d8]">{Number(t.table_rows || 0).toLocaleString()}</td>
                    <td className="px-4 py-2 tabular-nums text-[#8f8f9b]">{t.size_mb} MB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#111114] border border-[#24242b] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24242b] text-xs font-semibold text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#34d399]" /> Executed Schema Migrations ({data.migrations.length})
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#1e1e24]">
            {data.migrations.map((m: any) => (
              <div key={m.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono text-white">{m.migration_name}</span>
                <span className="text-[#8f8f9b] tabular-nums">{fmtDateTime(m.executed_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Errors */}
      <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-2 text-xs">
        <div className="font-semibold text-sm text-white">Recent System & Pipeline Errors</div>
        {!data.recent_errors?.length && !data.provider_errors?.length ? (
          <div className="text-[#787885] py-4">No recent failed generation jobs or provider HTTP errors recorded.</div>
        ) : (
          <div className="divide-y divide-[#1e1e24]">
            {data.recent_errors.map((e: any) => (
              <div key={e.id} className="py-2 flex justify-between gap-2">
                <span className="text-[#fca5a5]">[{e.type} · {e.model}] {e.error_message || 'Failed run'}</span>
                <span className="text-[#787885] tabular-nums">{fmtDateTime(e.created_at)}</span>
              </div>
            ))}
            {data.provider_errors.map((e: any) => (
              <div key={e.id} className="py-2 flex justify-between gap-2">
                <span className="text-[#fbbf24]">[{e.provider_id} HTTP {e.status_code}] {e.error_message || 'Provider error'}</span>
                <span className="text-[#787885] tabular-nums">{fmtDateTime(e.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
