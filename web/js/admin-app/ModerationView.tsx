import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Check, RefreshCw, ShieldAlert, Star } from 'lucide-react';
import { apiRequest, fmtDateTime } from './api';
import {
  AdminButton,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

export function ModerationView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/api/admin/moderation.php');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load moderation queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resolveReport = async (id: string, status: string, removeContent: boolean, restrictUser: boolean) => {
    try {
      await apiRequest('/api/admin/moderation.php', {
        method: 'POST',
        body: { action: 'resolve_report', id, status, remove_content: removeContent, restrict_user: restrictUser },
      });
      onNotify(`Report marked ${status}`);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Action failed', true);
    }
  };

  const moderateItem = async (contentType: 'run' | 'element', contentId: string, patch: Record<string, any>) => {
    try {
      await apiRequest('/api/admin/moderation.php', {
        method: 'POST',
        body: { action: 'moderate_item', content_type: contentType, content_id: contentId, ...patch },
      });
      onNotify('Content moderation updated');
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Moderation failed', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Content & Community Moderation</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Review user reports, manage featured community creations, and enforce safety policies</p>
        </div>
        <AdminButton size="sm" variant="secondary" onClick={load}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </AdminButton>
      </div>

      <AdminTabs defaultValue="reports">
        <AdminTabsList>
          <AdminTabsTrigger value="reports">User Reports ({data.reports.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="runs">Generated Content ({data.runs.length})</AdminTabsTrigger>
          <AdminTabsTrigger value="elements">Shared Elements ({data.elements.length})</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="reports" className="mt-4 space-y-2.5">
          {!data.reports.length ? (
            <EmptyState title="No community reports in queue" description="Flagged generations, elements, or abuse reports submitted by users will appear here." />
          ) : (
            data.reports.map((rep: any) => (
              <div key={rep.id} className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#fbbf24]" />
                    <span className="font-semibold text-white text-sm">{rep.reason}</span>
                    <StatusTag status={rep.status} />
                  </div>
                  <div className="text-xs text-[#8f8f9b]">
                    {rep.content_type}: {rep.content_id} · Reported user: {rep.reported_user_email || rep.reported_user_id || 'Unknown'} · {fmtDateTime(rep.created_at)}
                  </div>
                  {rep.details && <div className="text-xs text-[#c4c4cc]">{rep.details}</div>}
                </div>
                {rep.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <AdminButton size="sm" variant="secondary" onClick={() => resolveReport(rep.id, 'dismissed', false, false)}>
                      Dismiss
                    </AdminButton>
                    <AdminButton size="sm" variant="danger" onClick={() => resolveReport(rep.id, 'resolved', true, false)}>
                      Remove Content
                    </AdminButton>
                    <AdminButton size="sm" variant="danger" onClick={() => resolveReport(rep.id, 'resolved', true, true)}>
                      Remove & Suspend User
                    </AdminButton>
                  </div>
                )}
              </div>
            ))
          )}
        </AdminTabsContent>

        <AdminTabsContent value="runs" className="mt-4">
          {!data.runs.length ? (
            <EmptyState title="No generated runs to moderate" description="AI generation runs saved in MySQL will appear here for featuring or removal." />
          ) : (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
              {data.runs.map((r: any) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      [{r.type}] {r.prompt || r.model || r.id}
                    </div>
                    <div className="text-[#787885] mt-0.5">
                      {r.user_email || 'Anonymous'} · {fmtDateTime(r.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusTag status={r.moderation_status || 'approved'} />
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() => moderateItem('run', r.id, { is_featured: !r.is_featured })}
                    >
                      <Star className={`w-3.5 h-3.5 ${r.is_featured ? 'text-[#fbbf24] fill-[#fbbf24]' : 'text-[#787885]'}`} />
                      {r.is_featured ? 'Featured' : 'Feature'}
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        moderateItem('run', r.id, {
                          moderation_status: r.moderation_status === 'removed' ? 'approved' : 'removed',
                        })
                      }
                    >
                      {r.moderation_status === 'removed' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#34d399]" /> Restore
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5 text-[#f87171]" /> Remove
                        </>
                      )}
                    </AdminButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminTabsContent>

        <AdminTabsContent value="elements" className="mt-4">
          {!data.elements.length ? (
            <EmptyState title="No reusable elements in MySQL" description="Characters, wardrobe, environments, and audio elements saved by creators will appear here." />
          ) : (
            <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
              {data.elements.map((el: any) => (
                <div key={el.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-white">{el.title} <span className="text-[#38bdf8]">({el.category})</span></div>
                    <div className="text-[#787885] mt-0.5">{el.user_email || 'Community'} · {fmtDateTime(el.created_at)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusTag status={el.moderation_status || 'approved'} />
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() => moderateItem('element', el.id, { is_featured: !el.is_featured })}
                    >
                      <Star className={`w-3.5 h-3.5 ${el.is_featured ? 'text-[#fbbf24] fill-[#fbbf24]' : 'text-[#787885]'}`} />
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        moderateItem('element', el.id, {
                          moderation_status: el.moderation_status === 'removed' ? 'approved' : 'removed',
                        })
                      }
                    >
                      {el.moderation_status === 'removed' ? 'Restore' : 'Remove'}
                    </AdminButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminTabsContent>
      </AdminTabs>
    </div>
  );
}
