import { useEffect, useState, useCallback } from 'react';
import { Users, UserCog, BookOpen, FileQuestion, ClipboardList, Clock, TrendingUp } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StatCard, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';

interface AdminStats {
  students: number;
  teachers: number;
  pendingTeachers: number;
  subjects: number;
  questions: number;
  tests: number;
}

interface RecentActivity {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
  role: string;
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminStats>({ students: 0, teachers: 0, pendingTeachers: 0, subjects: 0, questions: 0, tests: 0 });
  const [recentUsers, setRecentUsers] = useState<RecentActivity[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);

    const [studentsRes, teachersRes, pendingRes, subjectsRes, questionsRes, testsRes, recentRes] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher'),
      supabase.from('teacher_profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('subjects').select('id', { count: 'exact', head: true }),
      supabase.from('questions').select('id', { count: 'exact', head: true }),
      supabase.from('mock_tests').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('id, full_name, email, role, created_at').order('created_at', { ascending: false }).limit(8),
    ]);

    setStats({
      students: studentsRes.count ?? 0,
      teachers: teachersRes.count ?? 0,
      pendingTeachers: pendingRes.count ?? 0,
      subjects: subjectsRes.count ?? 0,
      questions: questionsRes.count ?? 0,
      tests: testsRes.count ?? 0,
    });

    setRecentUsers((recentRes.data as RecentActivity[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <CardSpinner />;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-900 to-brand-950/30 p-6">
        <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-navy-400">Platform overview and management</p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Total Students" value={stats.students} icon={Users} color="brand" />
        <StatCard label="Total Teachers" value={stats.teachers} icon={UserCog} color="accent" />
        <StatCard label="Pending Teachers" value={stats.pendingTeachers} icon={Clock} color="warning" />
        <StatCard label="Total Subjects" value={stats.subjects} icon={BookOpen} color="success" />
        <StatCard label="Total Questions" value={stats.questions} icon={FileQuestion} color="brand" />
        <StatCard label="Total Tests" value={stats.tests} icon={ClipboardList} color="accent" />
      </div>

      {/* Recent Activity */}
      <div className="card p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
          <TrendingUp className="h-5 w-5 text-brand-400" />
          Recent Activity
        </h2>
        {recentUsers.length === 0 ? (
          <EmptyState icon={<Users className="h-8 w-8" />} title="No recent activity" />
        ) : (
          <div className="space-y-3">
            {recentUsers.map((user) => (
              <div key={user.id} className="flex items-center justify-between rounded-lg border border-navy-800 bg-navy-900/40 p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-bold text-white">
                    {user.full_name?.[0]?.toUpperCase() ?? user.email[0].toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{user.full_name}</p>
                    <p className="text-xs text-navy-400">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={user.role === 'student' ? 'info' : user.role === 'teacher' ? 'warning' : 'success'}>
                    {user.role}
                  </Badge>
                  <span className="text-xs text-navy-500">{new Date(user.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick links */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: 'Manage Teachers', link: '/admin/teachers', icon: UserCog, desc: 'Approve or reject teacher applications' },
          { label: 'Manage Students', link: '/admin/students', icon: Users, desc: 'View and manage student accounts' },
          { label: 'Education Structure', link: '/admin/structure', icon: BookOpen, desc: 'Manage boards, classes, and subjects' },
        ].map((item) => (
          <a key={item.label} href={item.link} className="card card-hover group p-5">
            <div className="mb-3 inline-flex rounded-xl bg-brand-500/10 p-2.5 text-brand-400 transition-transform group-hover:scale-110">
              <item.icon className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-white">{item.label}</h3>
            <p className="mt-1 text-sm text-navy-400">{item.desc}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
