import { useEffect, useState, useCallback, useMemo } from 'react';
import { CreditCard, Check, X, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge, StatCard } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatINR, formatDateTime } from '@/lib/format';
import { Clock, IndianRupee, CheckCircle2 } from 'lucide-react';
import type { Payment, PaymentStatus } from '@/types/database';

type PaymentRow = Payment & { profile?: { full_name: string; email: string } | null };

const statusVariant: Record<PaymentStatus, 'success' | 'warning' | 'error' | 'neutral'> = {
  paid: 'success', pending: 'warning', rejected: 'error', refunded: 'neutral',
};

export default function AdminPayments() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [filter, setFilter] = useState<'all' | PaymentStatus>('all');
  const [search, setSearch] = useState('');
  const [review, setReview] = useState<{ payment: PaymentRow; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('payments')
      .select('*, profile:profiles!payments_user_id_fkey(full_name, email)')
      .order('created_at', { ascending: false })
      .limit(500);
    setRows((data as unknown as PaymentRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const stats = useMemo(() => {
    const paid = rows.filter((r) => r.status === 'paid');
    return {
      pending: rows.filter((r) => r.status === 'pending').length,
      revenue: paid.reduce((s, r) => s + Number(r.amount), 0),
      paidCount: paid.length,
    };
  }, [rows]);

  const filtered = rows.filter((r) => {
    if (filter !== 'all' && r.status !== filter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      r.profile?.full_name?.toLowerCase().includes(q) ||
      r.profile?.email?.toLowerCase().includes(q) ||
      r.reference.toLowerCase().includes(q) ||
      r.package_name.toLowerCase().includes(q)
    );
  });

  const submitReview = async () => {
    if (!review) return;
    if (!review.approve && !note.trim()) return toast('Please add a reason for rejecting', 'error');
    setBusy(true);
    const { error } = await supabase.rpc('admin_review_payment', {
      p_payment_id: review.payment.id,
      p_approve: review.approve,
      p_note: note.trim(),
    });
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast(review.approve ? 'Payment approved and premium activated' : 'Payment rejected', 'success');
    setReview(null);
    setNote('');
    fetchData();
  };

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Payments" description="Verify student payments and activate premium access" />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Awaiting verification" value={stats.pending} icon={Clock} color="warning" />
        <StatCard label="Verified revenue" value={formatINR(stats.revenue)} icon={IndianRupee} color="success" />
        <StatCard label="Successful payments" value={stats.paidCount} icon={CheckCircle2} color="brand" />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input className="input-field pl-10" placeholder="Search by student, reference or package..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {(['all', 'pending', 'paid', 'rejected'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-all ${
                filter === f ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400 hover:border-navy-600'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-8 w-8" />} title="No payments found" description="Payments submitted by students will appear here." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-left text-xs text-navy-400">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Package</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-navy-800/50 hover:bg-navy-900/30">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{r.profile?.full_name || '—'}</p>
                      <p className="text-xs text-navy-400">{r.profile?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-navy-200">{r.package_name}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{formatINR(Number(r.amount))}</p>
                      {Number(r.discount_amount) > 0 && (
                        <p className="text-xs text-success-400">−{formatINR(Number(r.discount_amount))} coupon</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-navy-300">
                      {r.reference || '—'}
                      <p className="font-sans uppercase text-navy-500">{r.method}</p>
                    </td>
                    <td className="px-4 py-3 text-navy-300">{formatDateTime(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant[r.status]}>{r.status}</Badge>
                      {r.admin_note && <p className="mt-1 max-w-[160px] text-xs text-navy-500">{r.admin_note}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {r.status === 'pending' ? (
                        <div className="flex gap-1">
                          <button onClick={() => { setReview({ payment: r, approve: true }); setNote(''); }} className="btn-ghost px-2 text-success-400 hover:text-success-400" title="Approve"><Check className="h-4 w-4" /></button>
                          <button onClick={() => { setReview({ payment: r, approve: false }); setNote(''); }} className="btn-ghost px-2 text-error-400 hover:text-error-400" title="Reject"><X className="h-4 w-4" /></button>
                        </div>
                      ) : (
                        <span className="text-xs text-navy-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={!!review} onClose={() => setReview(null)} title={review?.approve ? 'Approve payment' : 'Reject payment'} size="sm">
        {review && (
          <div className="space-y-4">
            <div className="rounded-lg bg-navy-800/50 p-3 text-sm">
              <p className="text-white">{review.payment.profile?.full_name} · {review.payment.package_name}</p>
              <p className="mt-1 text-navy-300">{formatINR(Number(review.payment.amount))} · Ref <span className="font-mono">{review.payment.reference || '—'}</span></p>
            </div>
            <p className="text-sm text-navy-300">
              {review.approve
                ? 'Confirm you have received this amount in your account. Premium access will start immediately.'
                : 'The student will be notified with your reason.'}
            </p>
            <div>
              <label className="input-label">{review.approve ? 'Note (optional)' : 'Reason'}</label>
              <textarea rows={3} className="input-field resize-none" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-3">
              <button onClick={() => setReview(null)} className="btn-ghost">Cancel</button>
              <button onClick={submitReview} disabled={busy} className={review.approve ? 'btn-primary' : 'btn-danger'}>
                {busy ? 'Working...' : review.approve ? 'Approve & activate' : 'Reject payment'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
