import { useEffect, useState, useCallback, useMemo } from 'react';
import { Repeat, Plus, Ban, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge, StatCard } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatDate, daysLeft } from '@/lib/format';
import { Sparkles, Users } from 'lucide-react';
import type { Subscription, Package, Profile, SubscriptionStatus, Subject } from '@/types/database';

type SubRow = Subscription & { profile?: { full_name: string; email: string } | null };

const variant: Record<SubscriptionStatus, 'success' | 'neutral' | 'error'> = {
  active: 'success', expired: 'neutral', revoked: 'error',
};

export default function AdminSubscriptions() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<SubRow[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [students, setStudents] = useState<Pick<Profile, 'id' | 'full_name' | 'email'>[]>([]);
  const [filter, setFilter] = useState<'all' | SubscriptionStatus>('active');
  const [search, setSearch] = useState('');

  const [grantOpen, setGrantOpen] = useState(false);
  const [grant, setGrant] = useState<{ user_id: string; package_id: string; days: string; subject_ids: string[] }>({ user_id: '', package_id: '', days: '', subject_ids: [] });
  const [subjects, setSubjects] = useState<Pick<Subject, 'id' | 'name'>[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<SubRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    // make sure anything past its end date is marked expired before listing
    await supabase.rpc('refresh_subscription_status');
    const [s, p, st, sj] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('*, profile:profiles!subscriptions_user_id_fkey(full_name, email)')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('packages').select('*').order('display_order'),
      supabase.from('profiles').select('id, full_name, email').eq('role', 'student').order('full_name'),
      supabase.from('subjects').select('id, name').eq('is_active', true).order('name'),
    ]);
    setSubjects((sj.data as Pick<Subject, 'id' | 'name'>[]) ?? []);
    setRows((s.data as unknown as SubRow[]) ?? []);
    setPackages((p.data as Package[]) ?? []);
    setStudents((st.data as Pick<Profile, 'id' | 'full_name' | 'email'>[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.status === 'active' && new Date(r.ends_at) > new Date());
    const soon = active.filter((r) => daysLeft(r.ends_at) <= 7).length;
    return { active: new Set(active.map((r) => r.user_id)).size, soon };
  }, [rows]);

  const filtered = rows.filter((r) => {
    if (filter !== 'all' && r.status !== filter) return false;
    const q = search.toLowerCase();
    return !q || r.profile?.full_name?.toLowerCase().includes(q) || r.profile?.email?.toLowerCase().includes(q);
  });

  const studentMatches = students
    .filter((s) => {
      const q = studentQuery.toLowerCase();
      return !q || s.full_name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    })
    .slice(0, 6);

  const handleGrant = async () => {
    if (!grant.user_id) return toast('Select a student', 'error');
    if (!grant.package_id && !grant.days) return toast('Choose a package or enter a number of days', 'error');
    const pkg = packages.find((x) => x.id === grant.package_id);
    if (pkg?.subject_limit && grant.subject_ids.length === 0) return toast('Choose the subject(s) for this package', 'error');
    setBusy(true);
    const { error } = await supabase.rpc('admin_grant_subscription', {
      p_user_id: grant.user_id,
      p_package_id: grant.package_id || null,
      p_days: grant.days ? parseInt(grant.days, 10) : null,
      p_subject_ids: grant.subject_ids,
    });
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast('Premium access granted', 'success');
    setGrantOpen(false);
    setGrant({ user_id: '', package_id: '', days: '', subject_ids: [] });
    setStudentQuery('');
    fetchData();
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_revoke_subscription', {
      p_subscription_id: revokeTarget.id,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast('Subscription revoked', 'success');
    setRevokeTarget(null);
    setReason('');
    fetchData();
  };

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        description="Monitor and manage student subscriptions"
        action={<button onClick={() => setGrantOpen(true)} className="btn-primary"><Plus className="h-4 w-4" /> Grant Access</button>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Premium students" value={stats.active} icon={Sparkles} color="success" />
        <StatCard label="Expiring within 7 days" value={stats.soon} icon={Users} color="warning" />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input className="input-field pl-10" placeholder="Search students..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2">
          {(['active', 'expired', 'revoked', 'all'] as const).map((f) => (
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
        <EmptyState icon={<Repeat className="h-8 w-8" />} title="No subscriptions found" description="Subscriptions appear here after a payment is approved or access is granted." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-left text-xs text-navy-400">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Source</th>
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
                    <td className="px-4 py-3 text-navy-200">
                      {r.package_name}
                      <p className="text-xs text-navy-500">{r.all_subjects ? 'All subjects' : `${r.subject_ids.length} subject(s)`}</p>
                    </td>
                    <td className="px-4 py-3 text-navy-300">
                      {formatDate(r.starts_at)} → {formatDate(r.ends_at)}
                      {r.status === 'active' && <p className="text-xs text-success-400">{daysLeft(r.ends_at)} days left</p>}
                    </td>
                    <td className="px-4 py-3 text-navy-300 capitalize">{r.source.replace('_', ' ')}</td>
                    <td className="px-4 py-3">
                      <Badge variant={variant[r.status]}>{r.status}</Badge>
                      {r.revoked_reason && <p className="mt-1 text-xs text-navy-500">{r.revoked_reason}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {r.status === 'active' ? (
                        <button onClick={() => { setRevokeTarget(r); setReason(''); }} className="btn-ghost px-2 text-error-400 hover:text-error-400" title="Revoke">
                          <Ban className="h-4 w-4" />
                        </button>
                      ) : <span className="text-xs text-navy-500">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={grantOpen} onClose={() => setGrantOpen(false)} title="Grant premium access">
        <div className="space-y-4">
          <div>
            <label className="input-label">Student</label>
            <input className="input-field" placeholder="Search by name or email..." value={studentQuery} onChange={(e) => { setStudentQuery(e.target.value); setGrant({ ...grant, user_id: '' }); }} />
            <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
              {studentMatches.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setGrant({ ...grant, user_id: s.id }); setStudentQuery(s.full_name || s.email); }}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                    grant.user_id === s.id ? 'border-brand-500 bg-brand-500/10 text-white' : 'border-navy-800 text-navy-300 hover:border-navy-600'
                  }`}
                >
                  {s.full_name || 'Unnamed'} <span className="text-xs text-navy-500">{s.email}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Package</label>
              <select className="input-field" value={grant.package_id} onChange={(e) => setGrant({ ...grant, package_id: e.target.value, subject_ids: [] })}>
                <option value="">Custom duration</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.duration_days}d)</option>)}
              </select>
            </div>
            <div>
              <label className="input-label">Days (overrides package)</label>
              <input type="number" min={1} className="input-field" value={grant.days} onChange={(e) => setGrant({ ...grant, days: e.target.value })} />
            </div>
          </div>
          {(() => {
            const pkg = packages.find((x) => x.id === grant.package_id);
            if (!pkg?.subject_limit) return null;
            return (
              <div>
                <label className="input-label">Subjects (choose {pkg.subject_limit})</label>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {subjects.map((sj) => {
                    const on = grant.subject_ids.includes(sj.id);
                    return (
                      <button
                        key={sj.id}
                        type="button"
                        onClick={() => setGrant({
                          ...grant,
                          subject_ids: on ? grant.subject_ids.filter((x) => x !== sj.id) : [...grant.subject_ids, sj.id],
                        })}
                        className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${on ? 'border-brand-500 bg-brand-500/10 text-white' : 'border-navy-800 text-navy-300'}`}
                      >
                        {sj.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
          <div className="flex justify-end gap-3">
            <button onClick={() => setGrantOpen(false)} className="btn-ghost">Cancel</button>
            <button onClick={handleGrant} disabled={busy} className="btn-primary">{busy ? 'Granting...' : 'Grant Access'}</button>
          </div>
        </div>
      </Modal>

      <Modal open={!!revokeTarget} onClose={() => setRevokeTarget(null)} title="Revoke subscription" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-navy-300">
            {revokeTarget?.profile?.full_name} will lose premium access immediately unless they have another active subscription.
          </p>
          <div>
            <label className="input-label">Reason (optional)</label>
            <textarea rows={3} className="input-field resize-none" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => setRevokeTarget(null)} className="btn-ghost">Cancel</button>
            <button onClick={handleRevoke} disabled={busy} className="btn-danger">{busy ? 'Revoking...' : 'Revoke'}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
