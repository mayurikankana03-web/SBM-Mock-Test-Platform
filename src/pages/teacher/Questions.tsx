import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { Question, Subject, Chapter } from '@/types/database';

export default function TeacherQuestions() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<(Question & { subject?: Subject; chapter?: Chapter })[]>([]);
  const [search, setSearch] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('questions')
      .select('*, subject:subjects(*), chapter:chapters(*)')
      .eq('created_by', profile.id)
      .order('created_at', { ascending: false });

    setQuestions((data as (Question & { subject?: Subject; chapter?: Chapter })[]) ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from('questions').delete().eq('id', deleteId);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Question deleted', 'success');
    fetchData();
  };

  const filtered = questions.filter((q) =>
    q.question_text.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <CardSpinner />;

  return (
    <div>
      <PageHeader
        title="Question Bank"
        description="Manage your questions"
        action={<Link to="/teacher/questions/new" className="btn-primary"><Plus className="h-4 w-4" /> Add Question</Link>}
      />

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
        <input
          className="input-field pl-10"
          placeholder="Search questions..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileQuestion className="h-8 w-8" />}
          title="No questions yet"
          description="Create your first question to get started."
          action={<Link to="/teacher/questions/new" className="btn-primary"><Plus className="h-4 w-4" /> Add Question</Link>}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((q) => (
            <div key={q.id} className="card p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white line-clamp-2">{q.question_text}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant="info">{q.question_type === 'mcq' ? 'MCQ' : 'True/False'}</Badge>
                    <Badge variant="neutral">{q.difficulty}</Badge>
                    <Badge variant="neutral">{q.marks} marks</Badge>
                    {q.subject && <Badge variant="neutral">{q.subject.name}</Badge>}
                    {!q.is_active && <Badge variant="error">Inactive</Badge>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    to={`/teacher/questions/${q.id}/edit`}
                    className="rounded-lg border border-navy-700 p-2 text-navy-300 hover:border-brand-500 hover:text-white"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button
                    onClick={() => setDeleteId(q.id)}
                    className="rounded-lg border border-navy-700 p-2 text-navy-300 hover:border-error-500 hover:text-error-400"
                  >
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
        title="Delete Question?"
        message="This will permanently delete the question and all its options. This action cannot be undone."
        confirmText="Delete"
        danger
      />
    </div>
  );
}
