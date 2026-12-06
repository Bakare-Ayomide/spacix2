import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, RefreshCw, RotateCcw, Search, Star, Trash2, XCircle } from 'lucide-react';
import { apiRequest, fmtDateTime } from './api';
import type { GenerationRecord } from './types';
import {
  type AdminColumnDef,
  AdminButton,
  AdminDialog,
  ConfirmDialog,
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  StatCard,
  StatusTag,
} from './ui';
import { CheckCircle2, Clock, Film, AlertTriangle } from 'lucide-react';

export function GenerationsView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [items, setItems] = useState<GenerationRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, completed: 0, failed: 0, active: 0 });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspectItem, setInspectItem] = useState<GenerationRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GenerationRecord | null>(null);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
        search,
        type: typeFilter,
        status: statusFilter,
      });
      const res = await apiRequest<any>(`/api/admin/generations.php?${qs.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setPages(res.pages || 1);
      if (res.summary) setSummary(res.summary);
    } catch (err: any) {
      setError(err?.message || 'Failed to load AI generations');
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadRuns, 150);
    return () => clearTimeout(t);
  }, [loadRuns]);

  const runAction = async (id: string, action: string, extra: Record<string, any> = {}, msg = 'Updated') => {
    try {
      await apiRequest('/api/admin/generations.php', { method: 'POST', body: { id, action, ...extra } });
      onNotify(msg);
      loadRuns();
    } catch (err: any) {
      onNotify(err?.message || 'Action failed', true);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/generations.php?id=${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      onNotify('Generation deleted');
      setDeleteTarget(null);
      loadRuns();
    } catch (err: any) {
      onNotify(err?.message || 'Delete failed', true);
    }
  };

  const columns = useMemo<AdminColumnDef<GenerationRecord>[]>(
    () => [
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => (
          <span className="text-[11px] uppercase font-semibold tracking-wider text-[#38bdf8]">{row.original.type}</span>
        ),
      },
      {
        accessorKey: 'model',
        header: 'Model & Provider',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-white">{row.original.model || '—'}</div>
            <div className="text-[11px] text-[#787885]">{row.original.provider_id || 'internal'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'prompt',
        header: 'Prompt & Creator',
        cell: ({ row }) => (
          <div className="max-w-xs">
            <div className="text-xs text-[#e4e4e7] truncate">{row.original.prompt || '—'}</div>
            <div className="text-[11px] text-[#787885] truncate">{row.original.user_email || row.original.user_id || 'Anonymous'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusTag status={row.original.status} />,
      },
      {
        accessorKey: 'cost',
        header: 'Credits',
        cell: ({ row }) => <span className="tabular-nums font-medium text-white">{row.original.cost}</span>,
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        cell: ({ row }) => <span className="text-xs text-[#8f8f9b] tabular-nums">{fmtDateTime(row.original.created_at)}</span>,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const st = r.status.toLowerCase();
          return (
            <div className="flex items-center gap-1">
              <AdminButton size="sm" variant="ghost" title="Inspect metadata" onClick={() => setInspectItem(r)}>
                <Eye className="w-3.5 h-3.5" />
              </AdminButton>
              <AdminButton
                size="sm"
                variant="ghost"
                title={r.is_featured ? 'Unfeature' : 'Feature on Explore'}
                onClick={() => runAction(r.id, 'toggle_featured', { is_featured: !r.is_featured }, r.is_featured ? 'Unfeatured' : 'Featured')}
              >
                <Star className={`w-3.5 h-3.5 ${r.is_featured ? 'text-[#fbbf24] fill-[#fbbf24]' : 'text-[#787885]'}`} />
              </AdminButton>
              {(st === 'failed' || st === 'error') && (
                <AdminButton size="sm" variant="ghost" title="Retry job" onClick={() => runAction(r.id, 'retry', {}, 'Job queued for retry')}>
                  <RotateCcw className="w-3.5 h-3.5 text-[#38bdf8]" />
                </AdminButton>
              )}
              {(st === 'queued' || st === 'processing' || st === 'running') && (
                <AdminButton size="sm" variant="ghost" title="Cancel job" onClick={() => runAction(r.id, 'cancel', {}, 'Job cancelled')}>
                  <XCircle className="w-3.5 h-3.5 text-[#fbbf24]" />
                </AdminButton>
              )}
              <AdminButton size="sm" variant="ghost" title="Delete record" onClick={() => setDeleteTarget(r)}>
                <Trash2 className="w-3.5 h-3.5 text-[#f87171]" />
              </AdminButton>
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">AI Generation Management</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Inspect prompts, metadata, provider telemetry, retries, and failures</p>
        </div>
        <AdminButton size="sm" variant="secondary" onClick={loadRuns} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </AdminButton>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Jobs" value={Number(summary.total || 0)} icon={Film} />
        <StatCard label="Completed" value={Number(summary.completed || 0)} icon={CheckCircle2} accent="text-[#34d399]" />
        <StatCard label="Failed / Errors" value={Number(summary.failed || 0)} icon={AlertTriangle} accent="text-[#f87171]" />
        <StatCard label="Active / Queued" value={Number(summary.active || 0)} icon={Clock} accent="text-[#fbbf24]" />
      </div>

      <div className="bg-[#111114] border border-[#24242b] rounded-xl p-3 flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#787885] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search prompts, models, user emails, run IDs..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#17171c] border border-[#282832] text-sm outline-none focus:border-[#38bdf8]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => {
            setPage(1);
            setTypeFilter(e.target.value);
          }}
          className="h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-xs"
        >
          <option value="all">All Modalities</option>
          <option value="image">Image</option>
          <option value="video">Video</option>
          <option value="audio">Audio / Voice</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832] text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="Completed">Completed</option>
          <option value="Failed">Failed</option>
          <option value="Queued">Queued</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {error && <ErrorBanner error={error} onRetry={loadRuns} />}
      {loading && !items.length ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <DataTable
          data={items}
          columns={columns}
          page={page}
          pages={pages}
          total={total}
          onPageChange={setPage}
          emptyTitle="No generation runs recorded"
          emptyDescription="Completed, queued, and failed image/video/audio generations stored in MySQL will appear here."
        />
      )}

      <AdminDialog
        open={Boolean(inspectItem)}
        onOpenChange={(o) => !o && setInspectItem(null)}
        title={`Generation ${inspectItem?.id || ''}`}
        description={`${inspectItem?.type || ''} · ${inspectItem?.model || 'default'} · ${fmtDateTime(inspectItem?.created_at)}`}
        maxWidth="max-w-2xl"
      >
        {inspectItem && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
              <div className="text-[#8f8f9b] mb-1">Prompt</div>
              <div className="text-white whitespace-pre-wrap">{inspectItem.prompt || '(empty)'}</div>
            </div>
            {inspectItem.error_message && (
              <div className="bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-lg p-3 text-[#fca5a5]">
                <div className="font-semibold mb-1">Error Output</div>
                {inspectItem.error_message}
              </div>
            )}
            <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
              <div className="text-[#8f8f9b] mb-1">Metadata JSON</div>
              <pre className="text-[#d4d4d8] overflow-x-auto text-[11px]">
                {JSON.stringify(inspectItem.metadata || {}, null, 2)}
              </pre>
            </div>
            {inspectItem.result_url && (
              <div className="bg-[#17171c] border border-[#262630] rounded-lg p-3">
                <div className="text-[#8f8f9b] mb-1">Output URL</div>
                <div className="text-[#38bdf8] break-all">{inspectItem.result_url}</div>
              </div>
            )}
          </div>
        )}
      </AdminDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Generation Record"
        message={`Delete generation run ${deleteTarget?.id || ''} from MySQL?`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  );
}
