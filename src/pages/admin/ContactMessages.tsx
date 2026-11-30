import { useEffect, useState, useCallback } from 'react';
import { Mail, Trash2, Check, Archive, Reply } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatDateTime } from '@/lib/format';
import type { ContactMessage } from '@/types/database';

const variant: Record<ContactMessage['status'], 'info' | 'neutral' | 'success' | 'warning'> = {
  new: 'warning', read: 'neutral', replied: 'success', archived: 'neutral',
};

export default function AdminContactMessages() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ContactMessage[]>([]);
  const [filter, setFilter] = useState<'all' | ContactMessage['status']>('new');
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300);
    setRows((data as ContactMessage[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const setStatus = async (m: ContactMessage, status: ContactMessage['status']) => {
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('contact_messages').update({ status, handled_by: auth.user?.id ?? null }).eq('id', m.id);
    if (error) return toast(error.message, 'error');
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('contact_messages').delete().eq('id', deleteTarget.id);
    if (error) return toast(error.message, 'error');
    toast('Message deleted', 'success');
    fetchData();
  };

  const filtered = rows.filter((r) => filter === 'all' || r.status === filter);
  const newCount = rows.filter((r) => r.status === 'new').length;

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Contact Messages" description={newCount > 0 ? `${newCount} new message${newCount > 1 ? 's' : ''}` : 'Messages from the website contact form'} />

      <div className="mb-4 flex flex-wrap gap-2">
        {(['new', 'read', 'replied', 'archived', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize ${
              filter === f ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Mail className="h-8 w-8" />} title="No messages" description="New contact form messages will appear here." />
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => (
            <div key={m.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{m.subject || '(no subject)'}</p>
                  <p className="text-sm text-navy-300">
                    {m.name} · <a href={`mailto:${m.email}`} className="text-brand-400 hover:underline">{m.email}</a>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={variant[m.status]}>{m.status}</Badge>
                  <span className="text-xs text-navy-500">{formatDateTime(m.created_at)}</span>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line break-words text-sm text-navy-200">{m.message}</p>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-navy-800 pt-3">
                <a href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}`} onClick={() => setStatus(m, 'replied')} className="btn-secondary text-xs">
                  <Reply className="h-3.5 w-3.5" /> Reply by email
                </a>
                {m.status === 'new' && (
                  <button onClick={() => setStatus(m, 'read')} className="btn-ghost text-xs"><Check className="h-3.5 w-3.5" /> Mark read</button>
                )}
                {m.status !== 'archived' && (
                  <button onClick={() => setStatus(m, 'archived')} className="btn-ghost text-xs"><Archive className="h-3.5 w-3.5" /> Archive</button>
                )}
                <button onClick={() => setDeleteTarget(m)} className="btn-ghost ml-auto text-xs text-error-400 hover:text-error-400">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete message"
        message="This permanently removes the message."
        confirmText="Delete"
        danger
      />
    </div>
  );
}
