import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { MockTest, Subject } from '@/types/database';

export default function TeacherTests() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [tests, setTests] = useState<(MockTest & { subject?: Subject })[]>([]);
  const [search, setSearch] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('mock_tests')
      .select('*, subject:subjects(*)')
      .eq('created_by', profile.id)
      .order('created_at', { ascending: false });

    const testList = (data as (MockTest & { subject?: Subject })[]) ?? [];
    setTests(testList);

    // Get question counts
    const counts: Record<string, number> = {};
    await Promise.all(
      testList.map(async (t) => {
        const { count } = await supabase.from('mock_test_questions').select('id', { count: 'exact', head: true }).eq('test_id', t.id);
        counts[t.id] = count ?? 0;
      }),
    );
    setQuestionCounts(counts);
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from('mock_tests').delete().eq('id', deleteId);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Test deleted', 'success');
    fetchData();
  };

  const togglePublish = async (test: MockTest) => {
    const { error } = await supabase.from('mock_tests').update({ is_published: !test.is_published }).eq('id', test.id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast(test.is_published ? 'Test unpublished' : 'Test published', 'success');
    fetchData();
  };

  const filtered = tests.filter((t) => t.title.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader
        title="Mock Tests"
        description="Manage your mock tests"
        action={<Link to="/teacher/tests/new" className="btn-primary"><Plus className="h-4 w-4" /> Create Test</Link>}
      />

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
        <input className="input-field pl-10" placeholder="Search tests..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-8 w-8" />}
          title="No tests yet"
          description="Create your first mock test to get started."
          action={<Link to="/teacher/tests/new" className="btn-primary"><Plus className="h-4 w-4" /> Create Test</Link>}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((test) => (
            <div key={test.id} className="card p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-white">{test.title}</h3>
                  {test.subject && <p className="mt-0.5 text-xs text-navy-400">{test.subject.name}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant={test.is_published ? 'success' : 'warning'}>
                      {test.is_published ? 'Published' : 'Draft'}
                    </Badge>
                    <Badge variant={test.is_free ? 'success' : 'info'}>
                      {test.is_free ? 'Free' : 'Premium'}
                    </Badge>
                    <Badge variant="neutral">{questionCounts[test.id] ?? 0} questions</Badge>
                    <Badge variant="neutral">{test.duration_minutes} min</Badge>
                    <Badge variant="neutral">{test.total_marks} marks</Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => togglePublish(test)}
                    className="rounded-lg border border-navy-700 px-3 py-1.5 text-xs font-medium text-navy-300 hover:border-brand-500 hover:text-white"
                  >
                    {test.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <Link to={`/teacher/tests/${test.id}/edit`} className="rounded-lg border border-navy-700 p-2 text-navy-300 hover:border-brand-500 hover:text-white">
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button onClick={() => setDeleteId(test.id)} className="rounded-lg border border-navy-700 p-2 text-navy-300 hover:border-error-500 hover:text-error-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Test?"
        message="This will permanently delete the test and all its question associations. This action cannot be undone."
        confirmText="Delete"
        danger
      />
    </div>
  );
}
