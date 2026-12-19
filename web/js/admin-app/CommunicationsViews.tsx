import React, { useCallback, useEffect, useState } from 'react';
import { Bell, LifeBuoy, Mail, Plus, RefreshCw, Send } from 'lucide-react';
import { apiRequest, fmtDateTime } from './api';
import {
  AdminButton,
  AdminDialog,
  AdminTabs,
  AdminTabsContent,
  AdminTabsList,
  AdminTabsTrigger,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusTag,
} from './ui';

export function NotificationsView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    message: '',
    type: 'announcement',
    target_scope: 'all',
    target_value: '',
    channel: 'in_app',
  });
  const [smtp, setSmtp] = useState({
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    email_from_address: '',
    smtp_password: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<any>('/api/admin/notifications.php');
      setData(res);
      if (res.email_config) {
        setSmtp((prev) => ({
          ...prev,
          smtp_host: res.email_config.smtp_host || '',
          smtp_port: res.email_config.smtp_port || '587',
          smtp_user: res.email_config.smtp_user || '',
          email_from_address: res.email_config.email_from_address || '',
        }));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<any>('/api/admin/notifications.php', { method: 'POST', body: { action: 'send', ...form } });
      onNotify(`Dispatched to ${res.recipient_count} recipient(s)`);
      setForm({ title: '', message: '', type: 'announcement', target_scope: 'all', target_value: '', channel: 'in_app' });
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Dispatch failed', true);
    }
  };

  const saveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/notifications.php', { method: 'POST', body: { action: 'save_email_config', ...smtp } });
      onNotify('SMTP email configuration saved');
      setSmtp((p) => ({ ...p, smtp_password: '' }));
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Save failed', true);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorBanner error={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Notifications & Communications</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Broadcast announcements, maintenance alerts, targeted user messages, and SMTP settings</p>
        </div>
        <AdminButton size="sm" variant="secondary" onClick={load}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </AdminButton>
      </div>

      <AdminTabs defaultValue="compose">
        <AdminTabsList>
          <AdminTabsTrigger value="compose">Send & History ({data?.notifications?.length || 0})</AdminTabsTrigger>
          <AdminTabsTrigger value="smtp">Email / SMTP Config</AdminTabsTrigger>
        </AdminTabsList>

        <AdminTabsContent value="compose" className="mt-4 grid grid-cols-1 lg:grid-cols-5 gap-4">
          <form onSubmit={sendNotification} className="lg:col-span-2 bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-3 text-xs h-fit">
            <div className="font-semibold text-sm text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#38bdf8]" /> Dispatch Notification
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">Title</label>
              <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#9898a3] mb-1">Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                  <option value="announcement">Announcement</option>
                  <option value="maintenance">Maintenance Notice</option>
                  <option value="billing">Billing Alert</option>
                  <option value="direct">Direct Message</option>
                </select>
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Audience</label>
                <select value={form.target_scope} onChange={(e) => setForm({ ...form, target_scope: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-[#17171c] border border-[#282832]">
                  <option value="all">All Active Users</option>
                  <option value="tier">By Subscription Tier</option>
                  <option value="user">Specific User ID</option>
                </select>
              </div>
            </div>
            {form.target_scope !== 'all' && (
              <div>
                <label className="block text-[#9898a3] mb-1">{form.target_scope === 'tier' ? 'Tier Slug (free/creator/pro/enterprise)' : 'Target User ID'}</label>
                <input type="text" required value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
            )}
            <div>
              <label className="block text-[#9898a3] mb-1">Message Body</label>
              <textarea rows={4} required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full p-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <AdminButton type="submit" variant="primary" className="w-full">
              <Send className="w-3.5 h-3.5" /> Send Notification
            </AdminButton>
          </form>

          <div className="lg:col-span-3 bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-3">
            <div className="font-semibold text-sm text-white">Delivery History</div>
            {!data?.notifications?.length ? (
              <div className="py-8 text-center text-xs text-[#787885]">No platform notifications sent yet.</div>
            ) : (
              <div className="divide-y divide-[#1e1e24]">
                {data.notifications.map((n: any) => (
                  <div key={n.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{n.title}</span>
                      <StatusTag status={n.delivery_status} />
                    </div>
                    <p className="text-[#c4c4cc]">{n.message}</p>
                    <div className="text-[#787885] tabular-nums">
                      {n.type} · scope: {n.target_scope} · {n.recipient_count} recipients · {fmtDateTime(n.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AdminTabsContent>

        <AdminTabsContent value="smtp" className="mt-4">
          <form onSubmit={saveSmtp} className="max-w-lg bg-[#111114] border border-[#24242b] rounded-xl p-4 space-y-3 text-xs">
            <div className="font-semibold text-sm text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#38bdf8]" /> SMTP Relay Settings
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-[#9898a3] mb-1">SMTP Host</label>
                <input type="text" value={smtp.smtp_host} onChange={(e) => setSmtp({ ...smtp, smtp_host: e.target.value })} placeholder="mail.ticketplaster.com" className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
              <div>
                <label className="block text-[#9898a3] mb-1">Port</label>
                <input type="text" value={smtp.smtp_port} onChange={(e) => setSmtp({ ...smtp, smtp_port: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
              </div>
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">SMTP Username</label>
              <input type="text" value={smtp.smtp_user} onChange={(e) => setSmtp({ ...smtp, smtp_user: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">From Address</label>
              <input type="email" value={smtp.email_from_address} onChange={(e) => setSmtp({ ...smtp, email_from_address: e.target.value })} placeholder="noreply@flontmie.ticketplaster.com" className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <div>
              <label className="block text-[#9898a3] mb-1">
                SMTP Password {data?.email_config?.smtp_password_masked ? `(${data.email_config.smtp_password_masked})` : ''}
              </label>
              <input type="password" value={smtp.smtp_password} onChange={(e) => setSmtp({ ...smtp, smtp_password: e.target.value })} placeholder="Leave blank to keep existing" className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
            </div>
            <AdminButton type="submit" variant="primary">Save Email Configuration</AdminButton>
          </form>
        </AdminTabsContent>
      </AdminTabs>
    </div>
  );
}

export function SupportView({ onNotify }: { onNotify: (msg: string, isError?: boolean) => void }) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const [activeTicket, setActiveTicket] = useState<{ ticket: any; messages: any[] } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({ user_email: '', subject: '', category: 'general', priority: 'medium', message: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<any>(`/api/admin/support.php?status=${statusFilter}`);
      setTickets(res.tickets || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load support tickets');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openThread = async (id: string) => {
    try {
      const res = await apiRequest<any>(`/api/admin/support.php?id=${encodeURIComponent(id)}`);
      setActiveTicket(res);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load ticket thread', true);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    try {
      await apiRequest('/api/admin/support.php', {
        method: 'POST',
        body: { action: 'reply', ticket_id: activeTicket.ticket.id, message: replyText, is_internal_note: isInternal },
      });
      onNotify(isInternal ? 'Internal note added' : 'Reply sent to user');
      setReplyText('');
      openThread(activeTicket.ticket.id);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Reply failed', true);
    }
  };

  const updateTicketStatus = async (id: string, status: string) => {
    try {
      await apiRequest('/api/admin/support.php', { method: 'POST', body: { action: 'update', id, status } });
      onNotify(`Ticket marked ${status}`);
      if (activeTicket?.ticket.id === id) openThread(id);
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Update failed', true);
    }
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/support.php', { method: 'POST', body: { action: 'create', ...newTicket } });
      onNotify('Support ticket created');
      setNewOpen(false);
      setNewTicket({ user_email: '', subject: '', category: 'general', priority: 'medium', message: '' });
      load();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to create ticket', true);
    }
  };

  if (loading && !tickets.length) return <LoadingSkeleton rows={4} />;
  if (error && !tickets.length) return <ErrorBanner error={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Support & Incident Reports</h1>
          <p className="text-xs text-[#8f8f9b] mt-0.5">Manage user support requests, internal staff notes, and resolutions</p>
        </div>
        <div className="flex gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 px-2.5 rounded-lg bg-[#111114] border border-[#24242b] text-xs">
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <AdminButton size="sm" variant="primary" onClick={() => setNewOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> New Ticket
          </AdminButton>
        </div>
      </div>

      {!tickets.length ? (
        <EmptyState title="No support tickets found" description="User support submissions and incident tickets stored in MySQL will appear here." />
      ) : (
        <div className="bg-[#111114] border border-[#24242b] rounded-xl divide-y divide-[#1e1e24]">
          {tickets.map((t) => (
            <div
              key={t.id}
              onClick={() => openThread(t.id)}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#16161b] cursor-pointer text-xs"
            >
              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-[#38bdf8]" /> {t.subject}
                </div>
                <div className="text-[#8f8f9b]">
                  {t.user_email} · {t.category} · Priority: {t.priority} · {t.message_count} msg(s) · {fmtDateTime(t.updated_at)}
                </div>
              </div>
              <StatusTag status={t.status} />
            </div>
          ))}
        </div>
      )}

      {/* Ticket Thread Modal */}
      <AdminDialog
        open={Boolean(activeTicket)}
        onOpenChange={(o) => !o && setActiveTicket(null)}
        title={activeTicket?.ticket.subject || ''}
        description={`${activeTicket?.ticket.user_email || ''} · ${activeTicket?.ticket.category || ''}`}
        maxWidth="max-w-2xl"
      >
        {activeTicket && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#24242b]">
              <StatusTag status={activeTicket.ticket.status} />
              <div className="flex gap-1.5">
                {['open', 'in_progress', 'resolved', 'closed'].map((st) => (
                  <AdminButton key={st} size="sm" variant="secondary" onClick={() => updateTicketStatus(activeTicket.ticket.id, st)}>
                    Mark {st.replace('_', ' ')}
                  </AdminButton>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeTicket.messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-lg border ${
                    m.is_internal_note
                      ? 'bg-[#fbbf24]/10 border-[#fbbf24]/30'
                      : m.sender_role === 'admin'
                      ? 'bg-[#38bdf8]/10 border-[#38bdf8]/25'
                      : 'bg-[#17171c] border-[#25252e]'
                  }`}
                >
                  <div className="flex justify-between text-[11px] text-[#8f8f9b] mb-1">
                    <span className="font-semibold text-white">
                      {m.is_internal_note ? 'Internal Staff Note' : m.sender_role === 'admin' ? 'FLONTMIE Support' : 'User'}
                    </span>
                    <span className="tabular-nums">{fmtDateTime(m.created_at)}</span>
                  </div>
                  <div className="text-[#e4e4e7] whitespace-pre-wrap">{m.message}</div>
                </div>
              ))}
            </div>

            <form onSubmit={sendReply} className="space-y-2.5 pt-2 border-t border-[#24242b]">
              <textarea
                rows={3}
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={isInternal ? 'Write internal staff note (hidden from user)...' : 'Write reply to user...'}
                className="w-full p-2.5 rounded-lg bg-[#17171c] border border-[#282832]"
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-[#9898a3] cursor-pointer">
                  <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                  Internal staff note only
                </label>
                <AdminButton type="submit" variant="primary">Send {isInternal ? 'Note' : 'Reply'}</AdminButton>
              </div>
            </form>
          </div>
        )}
      </AdminDialog>

      <AdminDialog open={newOpen} onOpenChange={setNewOpen} title="Create Support Ticket" maxWidth="max-w-md">
        <form onSubmit={createTicket} className="space-y-3 text-xs">
          <div>
            <label className="block text-[#9898a3] mb-1">User Email</label>
            <input type="email" required value={newTicket.user_email} onChange={(e) => setNewTicket({ ...newTicket, user_email: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
          </div>
          <div>
            <label className="block text-[#9898a3] mb-1">Subject</label>
            <input type="text" required value={newTicket.subject} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#17171c] border border-[#282832]" />
          </div>
          <div>
            <label className="block text-[#9898a3] mb-1">Initial Message</label>
            <textarea rows={3} required value={newTicket.message} onChange={(e) => setNewTicket({ ...newTicket, message: e.target.value })} className="w-full p-2.5 rounded-lg bg-[#17171c] border border-[#282832]" />
          </div>
          <div className="flex justify-end gap-2">
            <AdminButton type="button" variant="secondary" onClick={() => setNewOpen(false)}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary">Create Ticket</AdminButton>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
