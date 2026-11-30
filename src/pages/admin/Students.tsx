import { useEffect, useState, useCallback } from 'react';
import { Search, Users, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { Profile } from '@/types/database';

export default function AdminStudents() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Profile[]>([]);
  const [search, setSearch] = useState('');
  const [toggleId, setToggleId] = useState<string | null>(null);
  const [toggleAction, setToggleAction] = useState<'grant' | 'revoke' | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'student')
      .order('created_at', { ascending: false });

    setStudents((data as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleToggleSub = async () => {
    if (!toggleId || !toggleAction) return;
    let error: { message: string } | null = null;
    if (toggleAction === 'grant') {
      ({ error } = await supabase.rpc('admin_grant_subscription', { p_user_id: toggleId, p_days: 30 }));
    } else {
      const { data: active } = await supabase
        .from('subscriptions')
        .select('id')
        .eq('user_id', toggleId)
        .eq('status', 'active');
      if (active && active.length > 0) {
        for (const sub of active) {
          const res = await supabase.rpc('admin_revoke_subscription', { p_subscription_id: sub.id, p_reason: 'Revoked from Students page' });
          if (res.error) { error = res.error; break; }
        }
      } else {
        // legacy flag with no subscription record
        ({ error } = await supabase.from('profiles').update({ subscription_status: false }).eq('id', toggleId));
      }
    }

    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(toggleAction === 'grant' ? 'Premium access granted for 30 days' : 'Premium access revoked', 'success');
    fetchData();
  };

  const filtered = students.filter((s) =>
    s.full_name.toLowerCase().includes(search.toLowerCase()) ||
    s.email.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Students" description={`${students.length} total students`} />

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
        <input className="input-field pl-10" placeholder="Search students..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Users className="h-8 w-8" />} title="No students found" description="Students will appear here after registering." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-left text-xs text-navy-400">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Subscription</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id} className="border-b border-navy-800/50 hover:bg-navy-900/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-xs font-bold text-white">
                          {student.full_name?.[0]?.toUpperCase() ?? student.email[0].toUpperCase()}
                        </div>
                        <span className="font-medium text-white">{student.full_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-navy-300">{student.email}</td>
                    <td className="px-4 py-3">
                      {student.subscription_status ? (
                        <Badge variant="success"><Sparkles className="h-3 w-3" /> Premium</Badge>
                      ) : (
                        <Badge variant="neutral">Free</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-navy-400">{new Date(student.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      {student.subscription_status ? (
                        <button
                          onClick={() => { setToggleId(student.id); setToggleAction('revoke'); }}
                          className="rounded-lg border border-navy-700 px-3 py-1.5 text-xs font-medium text-navy-300 hover:border-error-500 hover:text-error-400"
                        >
                          Revoke Premium
                        </button>
                      ) : (
                        <button
                          onClick={() => { setToggleId(student.id); setToggleAction('grant'); }}
                          className="rounded-lg border border-navy-700 px-3 py-1.5 text-xs font-medium text-navy-300 hover:border-success-500 hover:text-success-400"
                        >
                          Grant Premium
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={toggleId !== null}
        onClose={() => { setToggleId(null); setToggleAction(null); }}
        onConfirm={handleToggleSub}
        title={toggleAction === 'grant' ? 'Grant Premium Access?' : 'Revoke Premium Access?'}
        message={toggleAction === 'grant' ? 'This will give the student access to all premium tests.' : 'This will remove premium access. The student will lose access to premium tests.'}
        confirmText={toggleAction === 'grant' ? 'Grant' : 'Revoke'}
        danger={toggleAction === 'revoke'}
      />
    </div>
  );
}
