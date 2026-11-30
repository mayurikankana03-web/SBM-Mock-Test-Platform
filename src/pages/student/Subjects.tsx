import { useEffect, useState, useCallback } from 'react';
import {
  BookOpen, ChevronRight, Building2, Layers, GraduationCap,
  FileStack, FileText, ArrowLeft, FileQuestion, ClipboardList,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type {
  EducationCategory, Board, Exam, ClassLevel, Subject, Chapter, Topic,
} from '@/types/database';

type DrillLevel = 'category' | 'board' | 'exam' | 'class' | 'subject' | 'chapter';

interface SelectionPath {
  category?: EducationCategory;
  board?: Board;
  exam?: Exam;
  classLevel?: ClassLevel;
  subject?: Subject;
  chapter?: Chapter;
}

export default function StudentSubjects() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [drillLevel, setDrillLevel] = useState<DrillLevel>('category');
  const [path, setPath] = useState<SelectionPath>({});

  const [categories, setCategories] = useState<EducationCategory[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<ClassLevel[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});
  const [testCounts, setTestCounts] = useState<Record<string, number>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);

    // If student has board_id and class_id, pre-select them
    let startLevel: DrillLevel = 'category';
    let initialPath: SelectionPath = {};

    if (profile?.board_id && profile?.class_id) {
      const [boardRes, classRes] = await Promise.all([
        supabase.from('boards').select('*').eq('id', profile.board_id).maybeSingle(),
        supabase.from('classes').select('*').eq('id', profile.class_id).maybeSingle(),
      ]);

      if (boardRes.data && classRes.data) {
        const board = boardRes.data as Board;
        const classLevel = classRes.data as ClassLevel;

        const [catRes, examRes] = await Promise.all([
          supabase.from('education_categories').select('*').eq('id', board.category_id).maybeSingle(),
          supabase.from('exams').select('*').eq('id', classLevel.exam_id).maybeSingle(),
        ]);

        initialPath = {
          category: catRes.data as EducationCategory,
          board,
          exam: examRes.data as Exam,
          classLevel,
        };
        startLevel = 'subject';
      }
    }

    // Fetch categories always (for breadcrumb)
    const catRes = await supabase
      .from('education_categories')
      .select('*')
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    setCategories((catRes.data as EducationCategory[]) ?? []);

    if (startLevel === 'category') {
      setLoading(false);
      return;
    }

    // Pre-selected path — fetch subjects for the class
    setPath(initialPath);
    setDrillLevel(startLevel);

    if (initialPath.classLevel) {
      const [subjRes, chapRes] = await Promise.all([
        supabase.from('subjects').select('*').eq('class_id', initialPath.classLevel.id).eq('is_active', true).order('display_order').order('name'),
        supabase.from('chapters').select('*').eq('is_active', true).order('display_order').order('name'),
      ]);
      setSubjects((subjRes.data as Subject[]) ?? []);
      setChapters((chapRes.data as Chapter[]) ?? []);
      await loadCounts((subjRes.data as Subject[]) ?? []);
    }

    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const loadCounts = async (subjList: Subject[]) => {
    if (subjList.length === 0) return;

    const qCounts: Record<string, number> = {};
    const tCounts: Record<string, number> = {};

    const { data: counts } = await supabase.rpc('get_subject_counts', { p_subject_ids: subjList.map((s) => s.id) });
    ((counts as { subject_id: string; question_count: number; test_count: number }[] | null) ?? []).forEach((row) => {
      qCounts[row.subject_id] = Number(row.question_count);
      tCounts[row.subject_id] = Number(row.test_count);
    });

    setQuestionCounts(qCounts);
    setTestCounts(tCounts);
  };

  const selectCategory = async (cat: EducationCategory) => {
    setLoading(true);
    setPath({ category: cat });
    setDrillLevel('board');
    const { data } = await supabase
      .from('boards')
      .select('*')
      .eq('category_id', cat.id)
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    setBoards((data as Board[]) ?? []);
    setExams([]);
    setClasses([]);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    setLoading(false);
  };

  const selectBoard = async (board: Board) => {
    setLoading(true);
    setPath((p) => ({ ...p, board, exam: undefined, classLevel: undefined, subject: undefined, chapter: undefined }));
    setDrillLevel('exam');
    const { data } = await supabase
      .from('exams')
      .select('*')
      .eq('board_id', board.id)
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    setExams((data as Exam[]) ?? []);
    setClasses([]);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    setLoading(false);
  };

  const selectExam = async (exam: Exam) => {
    setLoading(true);
    setPath((p) => ({ ...p, exam, classLevel: undefined, subject: undefined, chapter: undefined }));
    setDrillLevel('class');
    const { data } = await supabase
      .from('classes')
      .select('*')
      .eq('exam_id', exam.id)
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    setClasses((data as ClassLevel[]) ?? []);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    setLoading(false);
  };

  const selectClass = async (cls: ClassLevel) => {
    setLoading(true);
    setPath((p) => ({ ...p, classLevel: cls, subject: undefined, chapter: undefined }));
    setDrillLevel('subject');
    const [subjRes, chapRes] = await Promise.all([
      supabase.from('subjects').select('*').eq('class_id', cls.id).eq('is_active', true).order('display_order').order('name'),
      supabase.from('chapters').select('*').eq('is_active', true).order('display_order').order('name'),
    ]);
    setSubjects((subjRes.data as Subject[]) ?? []);
    setChapters((chapRes.data as Chapter[]) ?? []);
    setTopics([]);
    await loadCounts((subjRes.data as Subject[]) ?? []);
    setLoading(false);
  };

  const selectSubject = async (subj: Subject) => {
    setLoading(true);
    setPath((p) => ({ ...p, subject: subj, chapter: undefined }));
    setDrillLevel('chapter');
    const { data } = await supabase
      .from('topics')
      .select('*')
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    const subjectChapters = chapters.filter((c) => c.subject_id === subj.id);
    const allTopics = (data as Topic[]) ?? [];
    // Filter topics to only those belonging to this subject's chapters
    const chapterIds = new Set(subjectChapters.map((c) => c.id));
    setTopics(allTopics.filter((t) => chapterIds.has(t.chapter_id)));
    setLoading(false);
  };

  const selectChapter = async (chap: Chapter) => {
    setLoading(true);
    setPath((p) => ({ ...p, chapter: chap }));
    setDrillLevel('chapter');
    const { data } = await supabase
      .from('topics')
      .select('*')
      .eq('chapter_id', chap.id)
      .eq('is_active', true)
      .order('display_order')
      .order('name');
    setTopics((data as Topic[]) ?? []);
    setLoading(false);
  };

  const goBack = () => {
    if (drillLevel === 'board') {
      setDrillLevel('category');
      setPath({});
    } else if (drillLevel === 'exam') {
      setDrillLevel('board');
      setPath((p) => ({ ...p, board: undefined }));
    } else if (drillLevel === 'class') {
      setDrillLevel('exam');
      setPath((p) => ({ ...p, exam: undefined }));
    } else if (drillLevel === 'subject') {
      setDrillLevel('class');
      setPath((p) => ({ ...p, classLevel: undefined }));
    } else if (drillLevel === 'chapter') {
      if (path.chapter) {
        setPath((p) => ({ ...p, chapter: undefined }));
        // Go back to subject view
        setDrillLevel('chapter');
      } else {
        setDrillLevel('subject');
        setPath((p) => ({ ...p, subject: undefined }));
      }
    }
  };

  const breadcrumbItems: { label: string; onClick?: () => void }[] = [];
  if (path.category) breadcrumbItems.push({ label: path.category.name });
  if (path.board) breadcrumbItems.push({ label: path.board.name });
  if (path.exam) breadcrumbItems.push({ label: path.exam.name });
  if (path.classLevel) breadcrumbItems.push({ label: path.classLevel.name });
  if (path.subject) breadcrumbItems.push({ label: path.subject.name });
  if (path.chapter) breadcrumbItems.push({ label: path.chapter.name });

  const config = {
    category: { icon: Building2, title: 'Education Categories', desc: 'Choose your education category to get started', color: 'text-brand-400', bg: 'bg-brand-500/10' },
    board: { icon: Layers, title: 'Boards', desc: 'Select your board or organization', color: 'text-accent-400', bg: 'bg-accent-500/10' },
    exam: { icon: GraduationCap, title: 'Exams', desc: 'Select your exam', color: 'text-success-400', bg: 'bg-success-500/10' },
    class: { icon: BookOpen, title: 'Classes', desc: 'Select your class or level', color: 'text-brand-400', bg: 'bg-brand-500/10' },
    subject: { icon: FileStack, title: 'Subjects', desc: 'Browse available subjects', color: 'text-accent-400', bg: 'bg-accent-500/10' },
    chapter: { icon: FileText, title: 'Chapters & Topics', desc: 'Explore chapters and their topics', color: 'text-success-400', bg: 'bg-success-500/10' },
  };

  const currentConfig = config[drillLevel];

  if (loading) return <CardSpinner />;

  // Render different content based on drill level
  const renderContent = () => {
    if (drillLevel === 'category') {
      if (categories.length === 0) {
        return (
          <EmptyState
            icon={<Building2 className="h-8 w-8" />}
            title="No categories available"
            description="Education categories will appear here once added by administrators."
          />
        );
      }
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => selectCategory(cat)}
              className="card card-hover group p-5 text-left"
            >
              <div className="flex items-start justify-between">
                <div className={`rounded-lg p-2.5 ${currentConfig.bg}`}>
                  <Building2 className={`h-5 w-5 ${currentConfig.color}`} />
                </div>
                <ChevronRight className="h-4 w-4 text-navy-500 transition-transform group-hover:translate-x-1" />
              </div>
              <h3 className="mt-3 font-semibold text-white">{cat.name}</h3>
              {cat.description && <p className="mt-1 text-sm text-navy-400 line-clamp-2">{cat.description}</p>}
            </button>
          ))}
        </div>
      );
    }

    if (drillLevel === 'board') {
      if (boards.length === 0) {
        return <EmptyState icon={<Layers className="h-8 w-8" />} title="No boards available" description="Boards will appear here once added." />;
      }
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <button key={board.id} onClick={() => selectBoard(board)} className="card card-hover group p-5 text-left">
              <div className="flex items-start justify-between">
                <div className={`rounded-lg p-2.5 ${currentConfig.bg}`}>
                  <Layers className={`h-5 w-5 ${currentConfig.color}`} />
                </div>
                <ChevronRight className="h-4 w-4 text-navy-500 transition-transform group-hover:translate-x-1" />
              </div>
              <h3 className="mt-3 font-semibold text-white">{board.name}</h3>
              {board.description && <p className="mt-1 text-sm text-navy-400 line-clamp-2">{board.description}</p>}
            </button>
          ))}
        </div>
      );
    }

    if (drillLevel === 'exam') {
      if (exams.length === 0) {
        return <EmptyState icon={<GraduationCap className="h-8 w-8" />} title="No exams available" description="Exams will appear here once added." />;
      }
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {exams.map((exam) => (
            <button key={exam.id} onClick={() => selectExam(exam)} className="card card-hover group p-5 text-left">
              <div className="flex items-start justify-between">
                <div className={`rounded-lg p-2.5 ${currentConfig.bg}`}>
                  <GraduationCap className={`h-5 w-5 ${currentConfig.color}`} />
                </div>
                <ChevronRight className="h-4 w-4 text-navy-500 transition-transform group-hover:translate-x-1" />
              </div>
              <h3 className="mt-3 font-semibold text-white">{exam.name}</h3>
              {exam.description && <p className="mt-1 text-sm text-navy-400 line-clamp-2">{exam.description}</p>}
            </button>
          ))}
        </div>
      );
    }

    if (drillLevel === 'class') {
      if (classes.length === 0) {
        return <EmptyState icon={<BookOpen className="h-8 w-8" />} title="No classes available" description="Classes will appear here once added." />;
      }
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <button key={cls.id} onClick={() => selectClass(cls)} className="card card-hover group p-5 text-left">
              <div className="flex items-start justify-between">
                <div className={`rounded-lg p-2.5 ${currentConfig.bg}`}>
                  <BookOpen className={`h-5 w-5 ${currentConfig.color}`} />
                </div>
                <ChevronRight className="h-4 w-4 text-navy-500 transition-transform group-hover:translate-x-1" />
              </div>
              <h3 className="mt-3 font-semibold text-white">{cls.name}</h3>
              {cls.description && <p className="mt-1 text-sm text-navy-400 line-clamp-2">{cls.description}</p>}
            </button>
          ))}
        </div>
      );
    }

    if (drillLevel === 'subject') {
      if (subjects.length === 0) {
        return <EmptyState icon={<FileStack className="h-8 w-8" />} title="No subjects available" description="Subjects will appear here once added." />;
      }
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subj) => {
            const subjChapters = chapters.filter((c) => c.subject_id === subj.id);
            return (
              <button key={subj.id} onClick={() => selectSubject(subj)} className="card card-hover group p-5 text-left">
                <div className="flex items-start justify-between">
                  <div className={`rounded-lg p-2.5 ${currentConfig.bg}`}>
                    <FileStack className={`h-5 w-5 ${currentConfig.color}`} />
                  </div>
                  <ChevronRight className="h-4 w-4 text-navy-500 transition-transform group-hover:translate-x-1" />
                </div>
                <h3 className="mt-3 font-semibold text-white">{subj.name}</h3>
                {subj.description && <p className="mt-1 text-sm text-navy-400 line-clamp-2">{subj.description}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {subj.code && <Badge variant="info">{subj.code}</Badge>}
                  <Badge variant="neutral">{subjChapters.length} chapters</Badge>
                  {(questionCounts[subj.id] ?? 0) > 0 && (
                    <Badge variant="success"><FileQuestion className="h-3 w-3" /> {questionCounts[subj.id]} questions</Badge>
                  )}
                  {(testCounts[subj.id] ?? 0) > 0 && (
                    <Badge variant="warning"><ClipboardList className="h-3 w-3" /> {testCounts[subj.id]} tests</Badge>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (drillLevel === 'chapter') {
      const subj = path.subject;
      if (!subj) return null;
      const subjChapters = chapters.filter((c) => c.subject_id === subj.id);
      const activeChapter = path.chapter;

      if (activeChapter) {
        // Show topics for the selected chapter
        const chapterTopics = topics.filter((t) => t.chapter_id === activeChapter.id);
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button onClick={() => { setPath((p) => ({ ...p, chapter: undefined })); }} className="btn-secondary text-sm">
                <ArrowLeft className="h-4 w-4" /> Back to chapters
              </button>
            </div>
            <h2 className="text-lg font-semibold text-white">{activeChapter.name} — Topics</h2>
            {chapterTopics.length === 0 ? (
              <EmptyState icon={<FileText className="h-8 w-8" />} title="No topics yet" description="Topics will appear here once added." />
            ) : (
              <div className="space-y-2">
                {chapterTopics.map((topic) => (
                  <div key={topic.id} className="card p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success-500/10 text-sm font-bold text-success-400">
                        {topic.topic_number || '•'}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-white">{topic.name}</p>
                        {topic.description && <p className="mt-0.5 text-sm text-navy-400">{topic.description}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      // Show chapter list for the subject
      if (subjChapters.length === 0) {
        return <EmptyState icon={<FileText className="h-8 w-8" />} title="No chapters yet" description="Chapters will appear here once added." />;
      }
      return (
        <div className="space-y-3">
          {subjChapters.map((chap) => {
            const chapTopics = topics.filter((t) => t.chapter_id === chap.id);
            return (
              <button
                key={chap.id}
                onClick={() => selectChapter(chap)}
                className="card card-hover group flex w-full items-center gap-4 p-4 text-left"
              >
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-sm font-bold text-brand-400">
                  {chap.chapter_number || '•'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-white">{chap.name}</p>
                  {chap.description && <p className="mt-0.5 text-sm text-navy-400 line-clamp-1">{chap.description}</p>}
                  <div className="mt-2 flex gap-2">
                    <Badge variant="neutral">{chapTopics.length} topics</Badge>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 flex-shrink-0 text-navy-500 transition-transform group-hover:translate-x-1" />
              </button>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return (
    <div>
      <PageHeader title="Subjects" description="Browse the academic hierarchy and explore subjects" />

      {/* Breadcrumb */}
      {breadcrumbItems.length > 0 && (
        <div className="mb-4 flex items-center gap-2 flex-wrap">
          {drillLevel !== 'category' && (
            <button onClick={goBack} className="flex items-center gap-1 text-sm text-brand-400 hover:text-brand-300">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            {breadcrumbItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-navy-600" />}
                <span className={`text-sm ${idx === breadcrumbItems.length - 1 ? 'font-medium text-white' : 'text-navy-400'}`}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Level header */}
      <div className="mb-6 flex items-center gap-3">
        <div className={`rounded-xl p-3 ${currentConfig.bg}`}>
          <currentConfig.icon className={`h-6 w-6 ${currentConfig.color}`} />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">{currentConfig.title}</h2>
          <p className="text-sm text-navy-400">{currentConfig.desc}</p>
        </div>
      </div>

      {renderContent()}
    </div>
  );
}
