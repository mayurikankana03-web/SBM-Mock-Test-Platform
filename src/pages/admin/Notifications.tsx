import { useEffect, useState, useCallback } from 'react';
import { Bell, Send, Trash2, Megaphone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatDateTime } from '@/lib/format';
import type { AppNotification, NotificationAudience, NotificationType } from '@/types/database';

const audienceLabel: Record<NotificationAudience, string> = {
  all: 'Everyone', students: 'Students', teachers: 'Teachers', user: 'Single user',
};
const typeVariant: Record<NotificationType, 'info' | 'success' | 'warning' | 'neutral'> = {
  info: 'info', success: 'success', warning: 'warning', promo: 'neutral',
};

export default function AdminNotifications() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AppNotification | null>(null);
  const [form, setForm] = useState<{ title: string; message: string; audience: Exclude<NotificationAudience, 'user'>; type: NotificationType }>({
    title: '', message: '', audience: 'all', type: 'info',
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    // personal system messages (audience = user) are not broadcasts, so keep them out of this list
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .neq('audience', 'user')
      .order('created_at', { ascending: false })
      .limit(100);
    setItems((data as AppNotification[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSend = async () => {
    if (!form.title.trim()) return toast('Title is required', 'error');
    if (!form.message.trim()) return toast('Message is required', 'error');
    setSending(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('notifications').insert({
      title: form.title.trim(),
      message: form.message.trim(),
      audience: form.audience,
      type: form.type,
      created_by: auth.user?.id ?? null,
    });
    setSending(false);
    if (error) return toast(error.message, 'error');
    toast('Notification sent', 'success');
    setOpen(false);
    setForm({ title: '', message: '', audience: 'all', type: 'info' });
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('notifications').delete().eq('id', deleteTarget.id);
    if (error) return toast(error.message, 'error');
    toast('Notification deleted', 'success');
    fetchData();
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Send and manage notifications to students and teachers"
        action={<button onClick={() => setOpen(true)} className="btn-primary"><Send className="h-4 w-4" /> New Notification</button>}
      />

      {loading ? (
        <CardSpinner />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-8 w-8" />}
          title="No notifications yet"
          description="Announcements you send to students and teachers will be listed here."
          action={<button onClick={() => setOpen(true)} className="btn-primary"><Send className="h-4 w-4" /> New Notification</button>}
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div key={n.id} className="card flex items-start gap-4 p-4">
              <div className="rounded-lg bg-brand-500/10 p-2.5 text-brand-400"><Megaphone className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-white">{n.title}</h3>
                  <Badge variant={typeVariant[n.type]}>{n.type}</Badge>
                  <Badge variant="neutral">{audienceLabel[n.audience]}</Badge>
                </div>
                <p className="mt-1 whitespace-pre-line text-sm text-navy-300">{n.message}</p>
                <p className="mt-2 text-xs text-navy-500">{formatDateTime(n.created_at)}</p>
              </div>
              <button onClick={() => setDeleteTarget(n)} className="btn-ghost px-2 text-error-400 hover:text-error-400"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New notification">
        <div className="space-y-4">
          <div>
            <label className="input-label">Title</label>
            <input className="input-field" value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Message</label>
            <textarea rows={4} className="input-field resize-none" value={form.message} maxLength={1000} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Send to</label>
              <select className="input-field" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as Exclude<NotificationAudience, 'user'> })}>
                <option value="all">Everyone</option>
                <option value="students">Students only</option>
                <option value="teachers">Teachers only</option>
              </select>
            </div>
            <div>
              <label className="input-label">Type</label>
              <select className="input-field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as NotificationType })}>
                <option value="info">Information</option>
                <option value="success">Good news</option>
                <option value="warning">Important</option>
                <option value="promo">Offer / promo</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
            <button onClick={handleSend} disabled={sending} className="btn-primary">{sending ? 'Sending...' : 'Send'} <Send className="h-4 w-4" /></button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete notification"
        message="This removes it for every recipient."
        confirmText="Delete"
        danger
      />
    </div>
  );
}
