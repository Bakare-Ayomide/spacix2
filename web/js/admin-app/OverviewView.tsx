import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  Cpu,
  CreditCard,
  Database,
  Film,
  HardDrive,
  RefreshCw,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { apiRequest, fmtCurrency, fmtDateTime } from './api';
import { GeoMap } from './GeoMap';
import type { AdminModuleId, OverviewData } from './types';
import { AdminButton, ErrorBanner, LoadingSkeleton, StatCard, StatusTag } from './ui';

export function OverviewView({ onNavigate }: { onNavigate: (mod: AdminModuleId) => void }) {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OverviewData>(`/api/admin/overview.php?range=${range}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Command Center metrics');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  const { kpis } = data;

  return (
    <div className="space-y-5">
      {/* Header & Range Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Command Center</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">
            Live platform telemetry synced directly from MySQL ({data.db_host})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#111114] border border-[#24242b] p-0.5">
            {(['7d', '30d', '90d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  range === r ? 'bg-[#38bdf8] text-[#04131d] font-semibold' : 'text-[#9898a3] hover:text-white'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
          <AdminButton size="sm" variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </AdminButton>
        </div>
      </div>

      {error && <ErrorBanner error={error} onRetry={load} />}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Registered Users"
          value={kpis.total_users.toLocaleString()}
          hint={`${kpis.active_users} active · ${kpis.active_24h} active 24h`}
          icon={Users}
        />
        <StatCard
          label="New Registrations"
          value={kpis.new_30d.toLocaleString()}
          hint={`${kpis.new_7d} in last 7 days · ${kpis.suspended_users} suspended`}
          icon={UserPlus}
          accent="text-[#34d399]"
        />
        <StatCard
          label="Total AI Generations"
          value={kpis.total_generations.toLocaleString()}
          hint={`${kpis.image_generations} img · ${kpis.video_generations} vid · ${kpis.audio_generations} audio`}
          icon={Film}
          accent="text-[#60a5fa]"
        />
        <StatCard
          label="Gross Revenue"
          value={fmtCurrency(kpis.revenue_usd)}
          hint={`${kpis.total_transactions} transactions · ${fmtCurrency(kpis.refunded_usd)} refunded`}
          icon={CreditCard}
          accent="text-[#34d399]"
        />
        <StatCard
          label="Credits Consumed"
          value={kpis.credits_consumed.toLocaleString()}
          hint={`${kpis.total_credits_balance.toLocaleString()} total user balance`}
          icon={Zap}
          accent="text-[#fbbf24]"
        />
        <StatCard
          label="Failed Jobs & Error Rate"
          value={`${kpis.failed_jobs} (${kpis.error_rate}%)`}
          hint={`${kpis.pending_jobs} queued / active jobs`}
          icon={AlertCircle}
          accent={kpis.error_rate > 5 ? 'text-[#f87171]' : 'text-[#9898a3]'}
        />
        <StatCard
          label="MySQL Storage"
          value={`${kpis.storage_mb} MB`}
          hint={`${kpis.db_tables} tables indexed`}
          icon={HardDrive}
        />
        <StatCard
          label="Queues Requiring Attention"
          value={`${kpis.open_tickets + kpis.pending_reports}`}
          hint={`${kpis.open_tickets} open tickets · ${kpis.pending_reports} reports`}
          icon={Database}
          accent="text-[#fbbf24]"
        />
      </div>

      {/* Interactive Recharts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Generations & Signups Timeline</h3>
              <p className="text-xs text-[#8f8f9b]">Daily activity across runs and new accounts</p>
            </div>
            <AdminButton size="sm" variant="ghost" onClick={() => onNavigate('generations')}>
              View Runs
            </AdminButton>
          </div>
          <div className="h-60 w-full">
            {data.timeseries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#787885]">
                No daily timeline records inside selected range yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.timeseries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="genGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="sigGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e1e26" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#787885' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#787885' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ background: '#16161b', border: '1px solid #2b2b36', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="generations" name="Generations" stroke="#38bdf8" fill="url(#genGrad)" strokeWidth={2} />
                  <Area type="monotone" dataKey="signups" name="New Users" stroke="#34d399" fill="url(#sigGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Revenue & Credit Consumption</h3>
              <p className="text-xs text-[#8f8f9b]">Daily USD revenue and generation credits spent</p>
            </div>
            <AdminButton size="sm" variant="ghost" onClick={() => onNavigate('finance')}>
              Finance
            </AdminButton>
          </div>
          <div className="h-60 w-full">
            {data.timeseries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#787885]">
                No revenue or credit consumption points inside selected range yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.timeseries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e1e26" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#787885' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#787885' }} />
                  <Tooltip
                    contentStyle={{ background: '#16161b', border: '1px solid #2b2b36', borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="credits" name="Credits Used" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revenue" name="Revenue ($)" fill="#34d399" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Geo Distribution Map */}
      <GeoMap data={data.geo} />

      {/* Provider Health + Operational Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#38bdf8]" />
              <h3 className="text-sm font-semibold text-white">AI Provider Health</h3>
            </div>
            <AdminButton size="sm" variant="ghost" onClick={() => onNavigate('providers')}>
              Configure
            </AdminButton>
          </div>
          <div className="divide-y divide-[#1e1e24]">
            {data.providers.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#787885]">No providers configured yet.</div>
            ) : (
              data.providers.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[#787885] capitalize">
                      {p.provider_type} · {p.total_requests} reqs / {p.total_errors} errs
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {p.last_latency_ms !== null && (
                      <span className="text-[#9898a3] tabular-nums">{p.last_latency_ms} ms</span>
                    )}
                    <StatusTag status={p.is_enabled ? p.health_status : 'disabled'} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#34d399]" />
              <h3 className="text-sm font-semibold text-white">Recent Operational Activity</h3>
            </div>
            <AdminButton size="sm" variant="ghost" onClick={() => onNavigate('security')}>
              Audit Logs
            </AdminButton>
          </div>
          <div className="divide-y divide-[#1e1e24] max-h-72 overflow-y-auto">
            {data.activity_feed.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#787885]">No recent generations or admin actions yet.</div>
            ) : (
              data.activity_feed.map((ev) => (
                <div key={`${ev.feed_type}-${ev.id}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">
                      {ev.feed_type === 'admin' ? ev.sub_type : `${ev.sub_type} generation`}
                      {ev.model ? ` · ${ev.model}` : ''}
                    </div>
                    <div className="text-[#787885] truncate">
                      {ev.actor_email || ev.actor_name || 'System'} · {fmtDateTime(ev.created_at)}
                    </div>
                  </div>
                  <StatusTag status={ev.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
