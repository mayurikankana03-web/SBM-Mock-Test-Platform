import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, ClipboardList, Plus, TrendingUp, Clock, AlertCircle, XCircle, FileText } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { StatCard, Badge } from '@/components/ui';
import { CardSpinner } from '@/components/ui/Spinner';

export default function TeacherDashboard() {
  const { profile, teacherProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ questions: 0, tests: 0, publishedTests: 0 });

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);

    const [qRes, tRes, pubRes] = await Promise.all([
      supabase.from('questions').select('id', { count: 'exact', head: true }).eq('created_by', profile.id),
      supabase.from('mock_tests').select('id', { count: 'exact', head: true }).eq('created_by', profile.id),
      supabase.from('mock_tests').select('id', { count: 'exact', head: true }).eq('created_by', profile.id).eq('is_published', true),
    ]);

    setStats({
      questions: qRes.count ?? 0,
      tests: tRes.count ?? 0,
      publishedTests: pubRes.count ?? 0,
    });
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <CardSpinner />;

  const isApproved = teacherProfile?.status === 'approved';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-900 to-brand-950/30 p-6">
        <p className="text-sm text-navy-400">Welcome,</p>
        <h1 className="mt-1 text-2xl font-bold text-white">{profile?.full_name}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant="info">Teacher</Badge>
          <Badge variant={isApproved ? 'success' : teacherProfile?.status === 'pending' ? 'warning' : 'error'}>
            {teacherProfile?.status ?? 'pending'}
          </Badge>
        </div>
      </div>

      {/* Approval status banner */}
      {teacherProfile && teacherProfile.status !== 'approved' && (
        <div className={`rounded-lg border p-4 ${
          teacherProfile.status === 'pending' ? 'border-warning-500/30 bg-warning-500/10' :
          'border-error-500/30 bg-error-500/10'
        }`}>
          <div className="flex items-start gap-3">
            {teacherProfile.status === 'pending' ? (
              <Clock className="h-5 w-5 flex-shrink-0 text-warning-400" />
            ) : (
              <XCircle className="h-5 w-5 flex-shrink-0 text-error-400" />
            )}
            <div>
              <p className={`text-sm font-medium ${
                teacherProfile.status === 'pending' ? 'text-warning-400' : 'text-error-400'
              }`}>
                {teacherProfile.status === 'pending' && 'Your teacher application is awaiting admin approval.'}
                {teacherProfile.status === 'rejected' && `Your application was rejected. ${teacherProfile.rejection_reason ? `Reason: ${teacherProfile.rejection_reason}` : ''}`}
                {teacherProfile.status === 'suspended' && 'Your account has been suspended. Please contact support.'}
              </p>
              <p className="mt-1 text-xs text-navy-400">
                {teacherProfile.status === 'pending'
                  ? 'You will be able to access the question bank and mock test management once approved.'
                  : 'Please contact the administrator for more information.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stats — only show for approved teachers */}
      {isApproved && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="My Questions" value={stats.questions} icon={FileQuestion} color="brand" />
          <StatCard label="My Tests" value={stats.tests} icon={ClipboardList} color="accent" />
          <StatCard label="Published Tests" value={stats.publishedTests} icon={TrendingUp} color="success" />
        </div>
      )}

      {/* Quick actions — only for approved teachers */}
      {isApproved && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Link to="/teacher/questions/new" className="card card-hover group p-6">
            <div className="mb-4 inline-flex rounded-xl bg-brand-500/10 p-3 text-brand-400 transition-transform group-hover:scale-110">
              <Plus className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-white">Add Question</h3>
            <p className="mt-2 text-sm text-navy-400">Create a new MCQ or True/False question for the question bank.</p>
          </Link>
          <Link to="/teacher/tests/new" className="card card-hover group p-6">
            <div className="mb-4 inline-flex rounded-xl bg-accent-500/10 p-3 text-accent-400 transition-transform group-hover:scale-110">
              <Plus className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-white">Create Test</h3>
            <p className="mt-2 text-sm text-navy-400">Build a mock test by selecting questions from the question bank.</p>
          </Link>
        </div>
      )}

      {/* Management links — only for approved teachers */}
      {isApproved && (
        <div className="flex gap-3">
          <Link to="/teacher/questions" className="btn-secondary flex-1">Manage Question Bank</Link>
          <Link to="/teacher/tests" className="btn-secondary flex-1">Manage Mock Tests</Link>
        </div>
      )}

      {/* Profile link — available to all teachers */}
      <div className="card p-6">
        <Link to="/teacher/profile" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-brand-400" />
            <div>
              <p className="font-medium text-white">View Profile</p>
              <p className="text-sm text-navy-400">Update your personal and teacher information</p>
            </div>
          </div>
          <AlertCircle className="h-4 w-4 text-navy-500" />
        </Link>
      </div>
    </div>
  );
}
