import { useEffect, useState, useCallback } from 'react';
import { Search, UserCog, CheckCircle, XCircle, PauseCircle, PlayCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { Profile, TeacherProfile } from '@/types/database';

interface TeacherWithProfile extends TeacherProfile {
  profile: Profile;
}

type ActionType = 'approve' | 'reject' | 'suspend' | 'reinstate';

export default function AdminTeachers() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState<TeacherWithProfile[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'suspended'>('all');
  const [actionTeacher, setActionTeacher] = useState<TeacherWithProfile | null>(null);
  const [actionType, setActionType] = useState<ActionType | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('teacher_profiles')
      .select('*, profile:profiles(*)')
      .order('created_at', { ascending: false });

    setTeachers((data as TeacherWithProfile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleAction = async () => {
    if (!actionTeacher || !actionType) return;

    const updates: Partial<TeacherProfile> = {};
    if (actionType === 'approve') {
      updates.status = 'approved';
      updates.approved_at = new Date().toISOString();
    } else if (actionType === 'reject') {
      updates.status = 'rejected';
      updates.rejection_reason = rejectReason;
    } else if (actionType === 'suspend') {
      updates.status = 'suspended';
    } else if (actionType === 'reinstate') {
      updates.status = 'approved';
    }

    const { error } = await supabase.from('teacher_profiles').update(updates).eq('id', actionTeacher.id);

    if (error) {
      toast(error.message, 'error');
      return;
    }

    const actionLabels: Record<ActionType, string> = {
      approve: 'approved',
      reject: 'rejected',
      suspend: 'suspended',
      reinstate: 'reinstated',
    };
    toast(`Teacher ${actionLabels[actionType]} successfully`, 'success');
    setActionTeacher(null);
    setActionType(null);
    setRejectReason('');
    fetchData();
  };

  const filtered = teachers.filter((t) => {
    if (filter !== 'all' && t.status !== filter) return false;
    if (search) {
      const name = t.profile?.full_name?.toLowerCase() ?? '';
      const email = t.profile?.email?.toLowerCase() ?? '';
      return name.includes(search.toLowerCase()) || email.includes(search.toLowerCase());
    }
    return true;
  });

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader title="Teachers" description={`${teachers.length} total teachers`} />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input className="input-field pl-10" placeholder="Search teachers..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {(['all', 'pending', 'approved', 'rejected', 'suspended'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize whitespace-nowrap transition-all ${
                filter === f ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-navy-700 text-navy-400 hover:border-navy-600'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<UserCog className="h-8 w-8" />} title="No teachers found" description="Teachers will appear here after registering." />
      ) : (
        <div className="space-y-3">
          {filtered.map((teacher) => (
            <div key={teacher.id} className="card p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-bold text-white">
                    {teacher.profile?.full_name?.[0]?.toUpperCase() ?? 'T'}
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{teacher.profile?.full_name}</h3>
                    <p className="text-xs text-navy-400">{teacher.profile?.email}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant={
                        teacher.status === 'approved' ? 'success' :
                        teacher.status === 'pending' ? 'warning' :
                        teacher.status === 'rejected' ? 'error' : 'error'
                      }>
                        {teacher.status}
                      </Badge>
                      {teacher.specialization && <Badge variant="neutral">{teacher.specialization}</Badge>}
                      {teacher.experience_years > 0 && <Badge variant="neutral">{teacher.experience_years} yrs exp</Badge>}
                    </div>
                    {teacher.qualifications && <p className="mt-2 text-xs text-navy-400">{teacher.qualifications}</p>}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap gap-2">
                  {teacher.status === 'pending' && (
                    <>
                      <button
                        onClick={() => { setActionTeacher(teacher); setActionType('approve'); }}
                        className="flex items-center gap-1.5 rounded-lg border border-success-500/30 px-3 py-1.5 text-xs font-medium text-success-400 hover:bg-success-500/10"
                      >
                        <CheckCircle className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => { setActionTeacher(teacher); setActionType('reject'); }}
                        className="flex items-center gap-1.5 rounded-lg border border-error-500/30 px-3 py-1.5 text-xs font-medium text-error-400 hover:bg-error-500/10"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {teacher.status === 'approved' && (
                    <button
                      onClick={() => { setActionTeacher(teacher); setActionType('suspend'); }}
                      className="flex items-center gap-1.5 rounded-lg border border-warning-500/30 px-3 py-1.5 text-xs font-medium text-warning-400 hover:bg-warning-500/10"
                    >
                      <PauseCircle className="h-3.5 w-3.5" /> Suspend
                    </button>
                  )}
                  {(teacher.status === 'suspended' || teacher.status === 'rejected') && (
                    <button
                      onClick={() => { setActionTeacher(teacher); setActionType('reinstate'); }}
                      className="flex items-center gap-1.5 rounded-lg border border-success-500/30 px-3 py-1.5 text-xs font-medium text-success-400 hover:bg-success-500/10"
                    >
                      <PlayCircle className="h-3.5 w-3.5" /> Reinstate
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Action confirmation */}
      {actionTeacher && actionType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setActionTeacher(null); setActionType(null); setRejectReason(''); }} />
          <div className="relative w-full max-w-md animate-scale-in">
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-white capitalize">
                {actionType} {actionTeacher.profile?.full_name}?
              </h3>
              {actionType === 'reject' && (
                <div className="mt-4">
                  <label className="input-label">Rejection Reason</label>
                  <textarea
                    rows={3}
                    className="input-field resize-none"
                    placeholder="Reason for rejection..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              )}
              <p className="mt-3 text-sm text-navy-400">
                {actionType === 'approve' && 'The teacher will gain access to all teacher features.'}
                {actionType === 'reject' && 'The teacher will be notified of the rejection.'}
                {actionType === 'suspend' && 'The teacher will lose access to teacher features.'}
                {actionType === 'reinstate' && 'The teacher will regain access to teacher features.'}
              </p>
              <div className="mt-6 flex justify-end gap-3">
                <button onClick={() => { setActionTeacher(null); setActionType(null); setRejectReason(''); }} className="btn-ghost">Cancel</button>
                <button
                  onClick={handleAction}
                  className={actionType === 'reject' || actionType === 'suspend' ? 'btn-danger' : 'btn-primary'}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
