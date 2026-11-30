import { useEffect, useState, useCallback } from 'react';
import { Check, Sparkles, Ticket, Copy, Clock, CheckCircle2, XCircle, Crown } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner } from '@/components/ui/Spinner';
import { formatINR, formatDuration, formatDate, formatDateTime, daysLeft } from '@/lib/format';
import type { Package, Payment, Subscription, CouponCheck, Subject } from '@/types/database';

// Fallbacks used only until the admin fills the payment settings (Admin > Settings)
const ENV_UPI_ID = import.meta.env.VITE_UPI_ID as string | undefined;
const ENV_PAYEE = (import.meta.env.VITE_PAYEE_NAME as string | undefined) ?? 'Smart Business Model';

export default function StudentPlans() {
  const { profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [packages, setPackages] = useState<Package[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [activeSub, setActiveSub] = useState<Subscription | null>(null);

  const [subjects, setSubjects] = useState<Pick<Subject, 'id' | 'name' | 'class_id'>[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [upiId, setUpiId] = useState<string>(ENV_UPI_ID ?? '');
  const [payee, setPayee] = useState<string>(ENV_PAYEE);
  const [payNote, setPayNote] = useState('');
  const [selected, setSelected] = useState<Package | null>(null);
  const [coupon, setCoupon] = useState('');
  const [couponInfo, setCouponInfo] = useState<CouponCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    if (!profile) return;
    await supabase.rpc('refresh_subscription_status');
    const [pk, pay, sub, subj, settings] = await Promise.all([
      supabase.from('packages').select('*').eq('is_active', true).order('display_order'),
      supabase.from('payments').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(20),
      supabase
        .from('subscriptions').select('*')
        .eq('user_id', profile.id).eq('status', 'active').gt('ends_at', new Date().toISOString())
        .order('ends_at', { ascending: false }).limit(1),
      supabase.from('subjects').select('id, name, class_id').eq('is_active', true).order('name'),
      supabase.from('site_settings').select('key, value').in('key', ['payment_upi_id', 'payment_payee_name', 'payment_instructions']),
    ]);
    const allSubjects = (subj.data as Pick<Subject, 'id' | 'name' | 'class_id'>[]) ?? [];
    // show the student's own class first when we know it
    const mine = profile.class_id ? allSubjects.filter((x) => x.class_id === profile.class_id) : [];
    setSubjects(mine.length > 0 ? mine : allSubjects);
    ((settings.data as { key: string; value: string }[] | null) ?? []).forEach((row) => {
      if (row.key === 'payment_upi_id' && row.value) setUpiId(row.value);
      if (row.key === 'payment_payee_name' && row.value) setPayee(row.value);
      if (row.key === 'payment_instructions') setPayNote(row.value);
    });
    setPackages((pk.data as Package[]) ?? []);
    setPayments((pay.data as Payment[]) ?? []);
    setActiveSub(((sub.data as Subscription[]) ?? [])[0] ?? null);
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const pending = payments.find((p) => p.status === 'pending');

  const openCheckout = (pkg: Package) => {
    setSelected(pkg);
    setChosen([]);
    setCoupon('');
    setCouponInfo(null);
    setReference('');
  };

  const applyCoupon = async () => {
    if (!selected || !coupon.trim()) return;
    setChecking(true);
    const { data, error } = await supabase.rpc('validate_coupon', { p_code: coupon.trim(), p_package_id: selected.id });
    setChecking(false);
    if (error) return toast(error.message, 'error');
    const result = data as CouponCheck;
    setCouponInfo(result);
    if (!result.valid) toast(result.message, 'error');
  };

  const required = selected?.subject_limit ? Math.min(selected.subject_limit, subjects.length) : 0;
  const toggleSubject = (id: string) => {
    setChosen((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (required > 0 && prev.length >= required) return required === 1 ? [id] : prev;
      return [...prev, id];
    });
  };

  const price = selected ? selected.price : 0;
  const discount = couponInfo?.valid ? Number(couponInfo.discount ?? 0) : 0;
  const total = Math.max(0, price - discount);

  const handleSubmit = async () => {
    if (!selected) return;
    if (required > 0 && chosen.length !== required) {
      return toast(`Please choose exactly ${required} subject${required > 1 ? 's' : ''}`, 'error');
    }
    if (total > 0 && reference.trim().length < 4) return toast('Enter the transaction / UTR number from your payment app', 'error');
    setSubmitting(true);
    const { data, error } = await supabase.rpc('submit_payment', {
      p_package_id: selected.id,
      p_coupon_code: couponInfo?.valid ? coupon.trim() : null,
      p_reference: reference.trim(),
      p_method: 'upi',
      p_subject_ids: chosen,
    });
    setSubmitting(false);
    if (error) return toast(error.message, 'error');
    const pay = data as Payment;
    toast(pay.status === 'paid' ? 'Premium activated!' : 'Payment submitted. We will verify it shortly.', 'success');
    setSelected(null);
    await refreshProfile();
    fetchData();
  };

  const copyUpi = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      toast('UPI ID copied', 'success');
    } catch {
      toast('Could not copy. Please copy it manually.', 'warning');
    }
  };

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Plans & Billing" description="Upgrade to unlock every premium mock test" />

      {activeSub && (
        <div className="card mb-6 flex flex-col gap-3 border-success-500/30 bg-success-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-success-500/10 p-2.5 text-success-400"><Crown className="h-6 w-6" /></div>
            <div>
              <p className="font-semibold text-white">Premium active · {activeSub.package_name}</p>
              <p className="text-sm text-navy-300">Valid until {formatDate(activeSub.ends_at)} ({daysLeft(activeSub.ends_at)} days left). Buying again extends your access.</p>
            </div>
          </div>
        </div>
      )}

      {pending && (
        <div className="card mb-6 flex items-start gap-3 border-warning-500/30 bg-warning-500/5 p-5">
          <Clock className="mt-0.5 h-5 w-5 text-warning-400" />
          <div>
            <p className="font-semibold text-white">Payment awaiting verification</p>
            <p className="text-sm text-navy-300">
              {pending.package_name} · {formatINR(Number(pending.amount))} · Ref <span className="font-mono">{pending.reference}</span>. Premium turns on as soon as we confirm it.
            </p>
          </div>
        </div>
      )}

      {packages.length === 0 ? (
        <div className="card p-8 text-center text-sm text-navy-400">No plans are available right now. Please check back soon.</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {packages.map((pkg) => (
            <div key={pkg.id} className={`card relative flex flex-col p-6 ${pkg.is_popular ? 'border-brand-500/40 shadow-lg shadow-brand-500/10' : ''}`}>
              {pkg.is_popular && (
                <div className="absolute -top-3 left-6 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">Most Popular</div>
              )}
              <h3 className="text-lg font-bold text-white">{pkg.name}</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold text-white">{pkg.price === 0 ? 'Free' : formatINR(pkg.price)}</span>
                <span className="text-sm text-navy-400">/ {formatDuration(pkg.duration_days)}</span>
              </div>
              <p className="mt-1 text-xs font-medium text-brand-300">
                {pkg.subject_limit ? `Any ${pkg.subject_limit} subject${pkg.subject_limit > 1 ? 's' : ''} of your choice` : 'All subjects'}
              </p>
              {pkg.description && <p className="mt-2 text-sm text-navy-400">{pkg.description}</p>}
              <ul className="mt-5 flex-1 space-y-2.5">
                {(pkg.features ?? []).map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-navy-300">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-400" /> <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => openCheckout(pkg)}
                disabled={!!pending}
                className={`mt-6 w-full ${pkg.is_popular ? 'btn-primary' : 'btn-secondary'}`}
              >
                <Sparkles className="h-4 w-4" /> {activeSub ? 'Extend with this plan' : 'Get this plan'}
              </button>
            </div>
          ))}
        </div>
      )}

      {payments.length > 0 && (
        <div className="mt-10">
          <h2 className="mb-3 text-lg font-semibold text-white">Payment history</h2>
          <div className="card divide-y divide-navy-800/60">
            {payments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  {p.status === 'paid' ? <CheckCircle2 className="h-5 w-5 text-success-400" />
                    : p.status === 'pending' ? <Clock className="h-5 w-5 text-warning-400" />
                    : <XCircle className="h-5 w-5 text-error-400" />}
                  <div>
                    <p className="text-sm font-medium text-white">{p.package_name}</p>
                    <p className="text-xs text-navy-400">{formatDateTime(p.created_at)}{p.reference ? ` · ${p.reference}` : ''}</p>
                    {p.status === 'rejected' && p.admin_note && <p className="text-xs text-error-400">{p.admin_note}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-white">{formatINR(Number(p.amount))}</span>
                  <Badge variant={p.status === 'paid' ? 'success' : p.status === 'pending' ? 'warning' : p.status === 'rejected' ? 'error' : 'neutral'}>{p.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `Checkout · ${selected.name}` : ''}>
        {selected && (
          <div className="space-y-5">
            {required > 0 && (
              <div>
                <label className="input-label">
                  Choose {required} subject{required > 1 ? 's' : ''} ({chosen.length}/{required} selected)
                </label>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {subjects.map((sj) => {
                    const on = chosen.includes(sj.id);
                    return (
                      <button
                        key={sj.id}
                        type="button"
                        onClick={() => toggleSubject(sj.id)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm ${
                          on ? 'border-brand-500 bg-brand-500/10 text-white' : 'border-navy-700 text-navy-300'
                        }`}
                      >
                        {sj.name}
                        {on && <Check className="h-4 w-4 text-brand-400" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="input-label">Have a coupon?</label>
              <div className="flex gap-2">
                <input
                  className="input-field font-mono uppercase"
                  placeholder="ENTER CODE"
                  value={coupon}
                  onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setCouponInfo(null); }}
                />
                <button onClick={applyCoupon} disabled={checking || !coupon.trim()} className="btn-secondary">
                  <Ticket className="h-4 w-4" /> {checking ? '...' : 'Apply'}
                </button>
              </div>
              {couponInfo && (
                <p className={`mt-1.5 text-xs ${couponInfo.valid ? 'text-success-400' : 'text-error-400'}`}>{couponInfo.message}</p>
              )}
            </div>

            <div className="space-y-1.5 rounded-lg bg-navy-800/50 p-4 text-sm">
              <div className="flex justify-between text-navy-300"><span>{selected.name}</span><span>{formatINR(price)}</span></div>
              {discount > 0 && <div className="flex justify-between text-success-400"><span>Coupon discount</span><span>−{formatINR(discount)}</span></div>}
              <div className="flex justify-between border-t border-navy-700 pt-2 text-base font-semibold text-white"><span>Total</span><span>{formatINR(total)}</span></div>
            </div>

            {total > 0 ? (
              <>
                <div className="rounded-lg border border-navy-700 p-4 text-sm text-navy-300">
                  <p className="font-medium text-white">How to pay</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>Pay <span className="font-semibold text-white">{formatINR(total)}</span> using any UPI app{upiId ? ' to the ID below' : ''}.</li>
                    <li>Copy the transaction / UTR number from the payment confirmation.</li>
                    <li>Paste it here and submit. We verify and activate premium.</li>
                  </ol>
                  {payNote && <p className="mt-2 text-xs text-navy-400">{payNote}</p>}
                  {upiId ? (
                    <div className="mt-3 flex items-center justify-between rounded-lg bg-navy-800 px-3 py-2">
                      <div>
                        <p className="text-xs text-navy-400">{payee}</p>
                        <p className="font-mono text-white">{upiId}</p>
                      </div>
                      <button onClick={copyUpi} className="btn-ghost px-2"><Copy className="h-4 w-4" /></button>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-warning-400">Payment details are not configured yet. Please contact support to complete your purchase.</p>
                  )}
                </div>
                <div>
                  <label className="input-label">Transaction / UTR number</label>
                  <input className="input-field font-mono" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. 412345678901" />
                </div>
              </>
            ) : (
              <p className="text-sm text-success-400">Nothing to pay. Premium will activate instantly.</p>
            )}

            <div className="flex justify-end gap-3">
              <button onClick={() => setSelected(null)} className="btn-ghost">Cancel</button>
              <button onClick={handleSubmit} disabled={submitting} className="btn-primary">
                {submitting ? 'Submitting...' : total > 0 ? 'Submit payment' : 'Activate premium'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
