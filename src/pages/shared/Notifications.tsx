import { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck, Info, CheckCircle2, AlertTriangle, Tag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { timeAgo } from '@/lib/format';
import type { AppNotification, NotificationType } from '@/types/database';

const icons: Record<NotificationType, typeof Info> = {
  info: Info, success: CheckCircle2, warning: AlertTriangle, promo: Tag,
};
const tone: Record<NotificationType, string> = {
  info: 'bg-brand-500/10 text-brand-400',
  success: 'bg-success-500/10 text-success-400',
  warning: 'bg-warning-500/10 text-warning-400',
  promo: 'bg-accent-500/10 text-accent-400',
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    if (!user) return;
    const [n, r] = await Promise.all([
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('notification_reads').select('notification_id').eq('user_id', user.id),
    ]);
    setItems((n.data as AppNotification[]) ?? []);
    setReadIds(new Set(((r.data as { notification_id: string }[]) ?? []).map((x) => x.notification_id)));
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const unread = items.filter((n) => !readIds.has(n.id)).length;

  const markAll = async () => {
    await supabase.rpc('mark_all_notifications_read');
    window.dispatchEvent(new Event('notifications-updated'));
    fetchData();
  };

  const markOne = async (id: string) => {
    if (!user || readIds.has(id)) return;
    setReadIds((prev) => new Set(prev).add(id));
    await supabase.from('notification_reads').insert({ notification_id: id, user_id: user.id });
    window.dispatchEvent(new Event('notifications-updated'));
  };

  if (loading) return <CardSpinner />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : 'You are all caught up'}
        action={unread > 0 ? <button onClick={markAll} className="btn-secondary"><CheckCheck className="h-4 w-4" /> Mark all read</button> : undefined}
      />
      {items.length === 0 ? (
        <EmptyState icon={<Bell className="h-8 w-8" />} title="No notifications" description="Announcements and account updates will show up here." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const Icon = icons[n.type];
            const isUnread = !readIds.has(n.id);
            return (
              <button
                key={n.id}
                onClick={() => markOne(n.id)}
                className={`card flex w-full items-start gap-4 p-4 text-left transition-colors hover:border-navy-600 ${isUnread ? 'border-brand-500/30' : ''}`}
              >
                <div className={`rounded-lg p-2.5 ${tone[n.type]}`}><Icon className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-white">{n.title}</h3>
                    {isUnread && <span className="h-2 w-2 rounded-full bg-brand-400" />}
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-navy-300">{n.message}</p>
                  <p className="mt-2 text-xs text-navy-500">{timeAgo(n.created_at)}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
