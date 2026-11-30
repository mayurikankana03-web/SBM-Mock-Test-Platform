import { useEffect, useState, useCallback } from 'react';
import { Clock, Award, FileQuestion, AlertCircle, X, Check, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui';
import { CardSpinner } from '@/components/ui/Spinner';
import type { MockTest, Subject, Chapter, Topic, Question, QuestionOption, Board, Exam, ClassLevel } from '@/types/database';

interface QuestionWithFullData extends Question {
  question_options?: QuestionOption[];
  board?: Board | null;
  exam?: Exam | null;
  class_level?: ClassLevel | null;
  subject?: Subject | null;
  chapter?: Chapter | null;
  topic?: Topic | null;
}

interface TestQuestionRow {
  id: string;
  test_id: string;
  question_id: string;
  marks: number;
  negative_marks: number;
  display_order: number;
  question?: QuestionWithFullData;
}

interface MockTestPreviewModalProps {
  open: boolean;
  onClose: () => void;
  test: (MockTest & { subject?: any; chapter?: any; topic?: any }) | null;
  hierarchyPath?: string;
}

export function MockTestPreviewModal({
  open,
  onClose,
  test,
  hierarchyPath,
}: MockTestPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<'instructions' | 'questions'>('instructions');
  const [loading, setLoading] = useState(false);
  const [testQuestions, setTestQuestions] = useState<TestQuestionRow[]>([]);

  const fetchQuestions = useCallback(async () => {
    if (!test || !open) return;
    setLoading(true);
    const { data } = await supabase
      .from('mock_test_questions')
      .select('*, question:questions(*, question_options(*), board:boards(*), exam:exams(*), class_level:classes(*), subject:subjects(*), chapter:chapters(*), topic:topics(*))')
      .eq('test_id', test.id)
      .order('display_order', { ascending: true });

    setTestQuestions((data as TestQuestionRow[]) ?? []);
    setLoading(false);
  }, [test, open]);

  useEffect(() => {
    if (open) {
      setActiveTab('instructions');
      fetchQuestions();
    } else {
      setTestQuestions([]);
    }
  }, [open, fetchQuestions]);

  if (!test) return null;

  return (
    <Modal open={open} onClose={onClose} title={`Test Preview: ${test.title}`} size="xl">
      <div className="space-y-4">
        {/* Navigation Tabs */}
        <div className="flex border-b border-navy-800">
          <button
            onClick={() => setActiveTab('instructions')}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'instructions'
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-navy-400 hover:text-white'
            }`}
          >
            Instructions View (Student View)
          </button>
          <button
            onClick={() => setActiveTab('questions')}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'questions'
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-navy-400 hover:text-white'
            }`}
          >
            Question Paper ({testQuestions.length} Questions)
          </button>
        </div>

        {activeTab === 'instructions' && (
          <div className="card space-y-6 p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white">{test.title}</h2>
                {hierarchyPath ? (
                  <p className="mt-1 text-xs text-navy-400">{hierarchyPath}</p>
                ) : (
                  test.subject && <p className="mt-1 text-xs text-navy-400">{test.subject.name}</p>
                )}
              </div>
              <div className="flex gap-2">
                <Badge variant={test.is_published ? 'success' : 'warning'}>
                  {test.is_published ? 'Published' : 'Draft'}
                </Badge>
                <Badge variant={test.is_free ? 'success' : 'info'}>
                  {test.is_free ? 'Free' : 'Premium'}
                </Badge>
              </div>
            </div>

            {test.description && <p className="text-sm text-navy-300">{test.description}</p>}

            {/* Metric boxes */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-3.5">
                <FileQuestion className="mb-1.5 h-5 w-5 text-brand-400" />
                <p className="text-xl font-bold text-white">{testQuestions.length}</p>
                <p className="text-xs text-navy-400">Questions</p>
              </div>
              <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-3.5">
                <Award className="mb-1.5 h-5 w-5 text-success-400" />
                <p className="text-xl font-bold text-white">{test.total_marks}</p>
                <p className="text-xs text-navy-400">Total Marks</p>
              </div>
              <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-3.5">
                <Clock className="mb-1.5 h-5 w-5 text-accent-400" />
                <p className="text-xl font-bold text-white">{test.duration_minutes}</p>
                <p className="text-xs text-navy-400">Minutes</p>
              </div>
              <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-3.5">
                <AlertCircle className="mb-1.5 h-5 w-5 text-warning-400" />
                <p className="text-xl font-bold text-white">{test.max_attempts ?? 'Unlimited'}</p>
                <p className="text-xs text-navy-400">Max Attempts</p>
              </div>
            </div>

            {/* Student Instructions */}
            <div className="rounded-lg border border-navy-800 bg-navy-900/40 p-4">
              <h3 className="font-semibold text-white">Student Instructions</h3>
              <ul className="mt-3 space-y-2 text-sm text-navy-300">
                <li className="flex items-start gap-2">
                  <span className="text-brand-400">•</span>
                  The test contains {testQuestions.length} questions worth {test.total_marks} total marks.
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-brand-400">•</span>
                  {test.timer_enabled
                    ? `Timer of ${test.duration_minutes} minutes will be enabled. The test auto-submits when time runs out.`
                    : 'There is no time limit for this test.'}
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-brand-400">•</span>
                  {test.max_attempts === null ? 'Students can attempt this test any number of times.' : `Students can attempt this test up to ${test.max_attempts} time(s).`}
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-brand-400">•</span>
                  Negative marks are deducted for incorrect answers where specified.
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'questions' && (
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
            {loading ? (
              <CardSpinner />
            ) : testQuestions.length === 0 ? (
              <div className="py-12 text-center text-navy-400">No questions attached to this test.</div>
            ) : (
              testQuestions.map((mtq, idx) => {
                const q = mtq.question;
                if (!q) return null;
                const sortedOptions = (q.question_options ?? []).sort((a, b) => a.display_order - b.display_order);

                return (
                  <div key={mtq.id} className="card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded bg-brand-500/20 text-xs font-semibold text-brand-400">
                          {idx + 1}
                        </span>
                        <Badge variant="neutral">{q.question_type === 'mcq' ? 'MCQ' : 'True/False'}</Badge>
                        <Badge variant="neutral">{q.difficulty}</Badge>
                        <Badge variant="info">+{mtq.marks} marks</Badge>
                        {mtq.negative_marks > 0 && (
                          <Badge variant="warning">-{mtq.negative_marks} neg</Badge>
                        )}
                      </div>
                    </div>

                    <p className="text-sm font-medium text-white">{q.question_text}</p>

                    {q.image_url && (
                      <div className="mt-2">
                        <img src={q.image_url} alt="Question diagram" className="max-h-48 rounded border border-navy-700 object-contain" />
                      </div>
                    )}

                    {/* Options */}
                    <div className="grid gap-2 pt-1 sm:grid-cols-2">
                      {sortedOptions.map((opt) => (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                            opt.is_correct
                              ? 'border-success-500/40 bg-success-500/10 text-success-300'
                              : 'border-navy-800 bg-navy-900/40 text-navy-300'
                          }`}
                        >
                          <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            opt.is_correct ? 'bg-success-500 text-white' : 'bg-navy-800 text-navy-400'
                          }`}>
                            {opt.option_label || '•'}
                          </span>
                          <span className="flex-1">{opt.option_text}</span>
                          {opt.is_correct && <CheckCircle2 className="h-4 w-4 text-success-400 flex-shrink-0" />}
                        </div>
                      ))}
                    </div>

                    {q.explanation && (
                      <div className="rounded-md border border-navy-800 bg-navy-900/60 p-2.5 text-xs text-navy-400">
                        <span className="font-semibold text-navy-300">Explanation: </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button onClick={onClose} className="btn-secondary">
            Close Preview
          </button>
        </div>
      </div>
    </Modal>
  );
}
