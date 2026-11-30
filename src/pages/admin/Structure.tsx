import { useEffect, useState, useCallback } from 'react';
import {
  Plus, ChevronRight, ChevronDown, Building2, Trash2, Pencil,
  Layers, GraduationCap, BookOpen, FileStack, FileText, Search,
  Power, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { Modal } from '@/components/ui/Modal';
import type {
  EducationCategory, Board, Exam, ClassLevel, Subject, Chapter, Topic,
} from '@/types/database';

type EntityType = 'category' | 'board' | 'exam' | 'class' | 'subject' | 'chapter' | 'topic';

interface HierarchyData {
  categories: EducationCategory[];
  boards: Board[];
  exams: Exam[];
  classes: ClassLevel[];
  subjects: Subject[];
  chapters: Chapter[];
  topics: Topic[];
}

interface ModalForm {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  level: string;
  code: string;
  chapterNumber: string;
  topicNumber: string;
  displayOrder: string;
  isActive: boolean;
}

const ENTITY_ICONS: Record<EntityType, typeof Building2> = {
  category: Building2,
  board: Layers,
  exam: GraduationCap,
  class: BookOpen,
  subject: FileStack,
  chapter: FileText,
  topic: FileText,
};

const ENTITY_LABELS: Record<EntityType, string> = {
  category: 'Category',
  board: 'Board',
  exam: 'Exam',
  class: 'Class',
  subject: 'Subject',
  chapter: 'Chapter',
  topic: 'Topic',
};

const TABLE_MAP: Record<EntityType, string> = {
  category: 'education_categories',
  board: 'boards',
  exam: 'exams',
  class: 'classes',
  subject: 'subjects',
  chapter: 'chapters',
  topic: 'topics',
};

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function AdminStructure() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<HierarchyData>({
    categories: [], boards: [], exams: [], classes: [], subjects: [], chapters: [], topics: [],
  });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<EntityType>('category');
  const [modalParentId, setModalParentId] = useState<string | null>(null);
  const [modalForm, setModalForm] = useState<ModalForm>({
    id: null, name: '', slug: '', description: '', level: '', code: '',
    chapterNumber: '', topicNumber: '', displayOrder: '', isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; type: EntityType; name: string; hasChildren: boolean } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [catRes, boardRes, examRes, classRes, subjRes, chapRes, topRes] = await Promise.all([
      supabase.from('education_categories').select('*').order('display_order').order('name'),
      supabase.from('boards').select('*').order('display_order').order('name'),
      supabase.from('exams').select('*').order('display_order').order('name'),
      supabase.from('classes').select('*').order('display_order').order('name'),
      supabase.from('subjects').select('*').order('display_order').order('name'),
      supabase.from('chapters').select('*').order('display_order').order('name'),
      supabase.from('topics').select('*').order('display_order').order('name'),
    ]);

    setData({
      categories: (catRes.data as EducationCategory[]) ?? [],
      boards: (boardRes.data as Board[]) ?? [],
      exams: (examRes.data as Exam[]) ?? [],
      classes: (classRes.data as ClassLevel[]) ?? [],
      subjects: (subjRes.data as Subject[]) ?? [],
      chapters: (chapRes.data as Chapter[]) ?? [],
      topics: (topRes.data as Topic[]) ?? [],
    });
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddModal = (type: EntityType, parentId: string | null = null) => {
    setModalType(type);
    setModalParentId(parentId);
    setModalForm({
      id: null, name: '', slug: '', description: '', level: '', code: '',
      chapterNumber: '', topicNumber: '', displayOrder: '', isActive: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (type: EntityType, item: Record<string, unknown>) => {
    setModalType(type);
    setModalParentId(null);
    setModalForm({
      id: item.id as string,
      name: (item.name as string) ?? '',
      slug: (item.slug as string) ?? '',
      description: (item.description as string) ?? '',
      level: item.level != null ? String(item.level) : '',
      code: (item.code as string) ?? '',
      chapterNumber: item.chapter_number != null ? String(item.chapter_number) : '',
      topicNumber: item.topic_number != null ? String(item.topic_number) : '',
      displayOrder: item.display_order != null ? String(item.display_order) : '',
      isActive: item.is_active as boolean,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!modalForm.name.trim()) {
      toast('Name is required', 'error');
      return;
    }

    setSaving(true);
    const slug = modalForm.slug || slugify(modalForm.name);
    const isEditing = modalForm.id !== null;

    const basePayload: Record<string, unknown> = {
      name: modalForm.name.trim(),
      slug,
      description: modalForm.description,
      display_order: parseInt(modalForm.displayOrder) || 0,
      is_active: modalForm.isActive,
    };

    if (modalType === 'class') {
      basePayload.level = parseInt(modalForm.level) || 0;
    }
    if (modalType === 'subject') {
      basePayload.code = modalForm.code;
    }
    if (modalType === 'chapter') {
      basePayload.chapter_number = parseInt(modalForm.chapterNumber) || 0;
    }
    if (modalType === 'topic') {
      basePayload.topic_number = parseInt(modalForm.topicNumber) || 0;
    }

    let error: { message: string } | null = null;

    if (isEditing) {
      const { error: e } = await supabase
        .from(TABLE_MAP[modalType])
        .update(basePayload)
        .eq('id', modalForm.id);
      error = e;
    } else {
      if (modalType === 'board') basePayload.category_id = modalParentId;
      if (modalType === 'exam') basePayload.board_id = modalParentId;
      if (modalType === 'class') basePayload.exam_id = modalParentId;
      if (modalType === 'subject') basePayload.class_id = modalParentId;
      if (modalType === 'chapter') basePayload.subject_id = modalParentId;
      if (modalType === 'topic') basePayload.chapter_id = modalParentId;

      const { error: e } = await supabase
        .from(TABLE_MAP[modalType])
        .insert(basePayload);
      error = e;
    }

    setSaving(false);

    if (error) {
      toast(error.message, 'error');
      return;
    }

    toast(isEditing ? 'Updated successfully' : 'Created successfully', 'success');
    setModalOpen(false);
    fetchData();
  };

  const handleToggleActive = async (type: EntityType, id: string, currentActive: boolean) => {
    const { error } = await supabase
      .from(TABLE_MAP[type])
      .update({ is_active: !currentActive })
      .eq('id', id);

    if (error) {
      toast(error.message, 'error');
      return;
    }

    toast(currentActive ? 'Deactivated' : 'Activated', 'success');
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase
      .from(TABLE_MAP[deleteTarget.type])
      .delete()
      .eq('id', deleteTarget.id);

    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Deleted successfully', 'success');
    fetchData();
  };

  const matchesSearch = (name: string): boolean => {
    if (!search.trim()) return true;
    return name.toLowerCase().includes(search.toLowerCase());
  };

  const filterActive = <T extends { is_active: boolean }>(items: T[]): T[] => {
    if (showInactive) return items;
    return items.filter((i) => i.is_active);
  };

  if (loading) return <CardSpinner />;

  const emptyForm = (
    <div className="space-y-4">
      <div>
        <label className="input-label">Name</label>
        <input className="input-field" value={modalForm.name} onChange={(e) => setModalForm({ ...modalForm, name: e.target.value })} autoFocus />
      </div>
      <div>
        <label className="input-label">Slug (optional)</label>
        <input className="input-field" placeholder="auto-generated from name" value={modalForm.slug} onChange={(e) => setModalForm({ ...modalForm, slug: e.target.value })} />
      </div>
      {modalType === 'class' && (
        <div>
          <label className="input-label">Level (number)</label>
          <input type="number" className="input-field" placeholder="9" value={modalForm.level} onChange={(e) => setModalForm({ ...modalForm, level: e.target.value })} />
        </div>
      )}
      {modalType === 'subject' && (
        <div>
          <label className="input-label">Code (optional)</label>
          <input className="input-field" placeholder="MATH09" value={modalForm.code} onChange={(e) => setModalForm({ ...modalForm, code: e.target.value })} />
        </div>
      )}
      {modalType === 'chapter' && (
        <div>
          <label className="input-label">Chapter Number</label>
          <input type="number" className="input-field" placeholder="1" value={modalForm.chapterNumber} onChange={(e) => setModalForm({ ...modalForm, chapterNumber: e.target.value })} />
        </div>
      )}
      {modalType === 'topic' && (
        <div>
          <label className="input-label">Topic Number</label>
          <input type="number" className="input-field" placeholder="1" value={modalForm.topicNumber} onChange={(e) => setModalForm({ ...modalForm, topicNumber: e.target.value })} />
        </div>
      )}
      <div>
        <label className="input-label">Display Order (optional)</label>
        <input type="number" className="input-field" placeholder="0" value={modalForm.displayOrder} onChange={(e) => setModalForm({ ...modalForm, displayOrder: e.target.value })} />
      </div>
      <div>
        <label className="input-label">Description (optional)</label>
        <textarea rows={2} className="input-field resize-none" value={modalForm.description} onChange={(e) => setModalForm({ ...modalForm, description: e.target.value })} />
      </div>
      {modalForm.id && (
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={modalForm.isActive} onChange={(e) => setModalForm({ ...modalForm, isActive: e.target.checked })} className="h-4 w-4 rounded border-navy-600" />
          <span className="text-sm text-navy-300">Active</span>
        </label>
      )}
      <div className="flex justify-end gap-3 pt-2">
        <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? 'Saving...' : modalForm.id ? 'Save Changes' : 'Create'}
        </button>
      </div>
    </div>
  );

  // Render tree row helper
  const renderRow = (
    item: EducationCategory | Board | Exam | ClassLevel | Subject | Chapter | Topic,
    type: EntityType,
    childCount: number,
    childLabel: string,
    depth: number,
  ) => {
    const Icon = ENTITY_ICONS[type];
    const isExpanded = expanded.has(item.id);
    const hasChildren = childCount > 0;

    return (
      <div key={item.id}>
        <div
          className="flex items-center justify-between border-b border-navy-800/40 p-2.5 hover:bg-navy-900/30"
          style={{ paddingLeft: `${depth * 20 + 10}px` }}
        >
          <div className="flex flex-1 items-center gap-2 min-w-0">
            {hasChildren ? (
              <button onClick={() => toggleExpand(item.id)} className="flex-shrink-0">
                {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-navy-400" /> : <ChevronRight className="h-3.5 w-3.5 text-navy-400" />}
              </button>
            ) : (
              <span className="w-3.5 flex-shrink-0" />
            )}
            <Icon className={`h-4 w-4 flex-shrink-0 ${item.is_active ? 'text-brand-400' : 'text-navy-600'}`} />
            <span className={`text-sm truncate ${item.is_active ? 'text-white' : 'text-navy-500'}`}>{item.name}</span>
            {!item.is_active && <Badge variant="neutral">inactive</Badge>}
            {hasChildren && <Badge variant="neutral">{childCount} {childLabel}</Badge>}
          </div>
          <div className="flex flex-shrink-0 gap-1">
            {type !== 'topic' && (
              <button
                onClick={() => openAddModal(getChildType(type), item.id)}
                className="rounded p-1 text-navy-400 hover:text-brand-400"
                title={`Add ${getChildType(type)}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={() => openEditModal(type, item as unknown as Record<string, unknown>)}
              className="rounded p-1 text-navy-400 hover:text-white"
              title="Edit"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => handleToggleActive(type, item.id, item.is_active)}
              className="rounded p-1 text-navy-400 hover:text-warning-400"
              title={item.is_active ? 'Deactivate' : 'Activate'}
            >
              <Power className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                const children = countChildren(type, item.id);
                setDeleteTarget({
                  id: item.id,
                  type,
                  name: item.name,
                  hasChildren: children > 0,
                });
              }}
              className="rounded p-1 text-navy-400 hover:text-error-400"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {isExpanded && hasChildren && renderChildren(type, item.id, depth + 1)}
      </div>
    );
  };

  const getChildType = (parent: EntityType): EntityType => {
    const order: EntityType[] = ['category', 'board', 'exam', 'class', 'subject', 'chapter', 'topic'];
    const idx = order.indexOf(parent);
    return order[idx + 1] ?? 'topic';
  };

  const countChildren = (type: EntityType, id: string): number => {
    switch (type) {
      case 'category': return filterActive(data.boards.filter((b) => b.category_id === id)).length;
      case 'board': return filterActive(data.exams.filter((e) => e.board_id === id)).length;
      case 'exam': return filterActive(data.classes.filter((c) => c.exam_id === id)).length;
      case 'class': return filterActive(data.subjects.filter((s) => s.class_id === id)).length;
      case 'subject': return filterActive(data.chapters.filter((c) => c.subject_id === id)).length;
      case 'chapter': return filterActive(data.topics.filter((t) => t.chapter_id === id)).length;
      default: return 0;
    }
  };

  const renderChildren = (parentType: EntityType, parentId: string, depth: number) => {
    const childType = getChildType(parentType);
    let children: (EducationCategory | Board | Exam | ClassLevel | Subject | Chapter | Topic)[] = [];

    switch (parentType) {
      case 'category':
        children = filterActive(data.boards.filter((b) => b.category_id === parentId));
        break;
      case 'board':
        children = filterActive(data.exams.filter((e) => e.board_id === parentId));
        break;
      case 'exam':
        children = filterActive(data.classes.filter((c) => c.exam_id === parentId));
        break;
      case 'class':
        children = filterActive(data.subjects.filter((s) => s.class_id === parentId));
        break;
      case 'subject':
        children = filterActive(data.chapters.filter((c) => c.subject_id === parentId));
        break;
      case 'chapter':
        children = filterActive(data.topics.filter((t) => t.chapter_id === parentId));
        break;
      default:
        return null;
    }

    if (children.length === 0) {
      return (
        <div className="py-2 text-xs text-navy-500 italic" style={{ paddingLeft: `${depth * 20 + 30}px` }}>
          No {childType}s yet
        </div>
      );
    }

    return (
      <div>
        {children
          .filter((c) => matchesSearch(c.name))
          .map((child) => renderRow(child, childType, countChildren(childType, child.id), getChildLabel(childType), depth))}
      </div>
    );
  };

  const getChildLabel = (type: EntityType): string => {
    const labels: Record<EntityType, string> = {
      category: 'boards',
      board: 'exams',
      exam: 'classes',
      class: 'subjects',
      subject: 'chapters',
      chapter: 'topics',
      topic: '',
    };
    return labels[type];
  };

  const filteredCategories = filterActive(data.categories).filter((c) => matchesSearch(c.name));

  return (
    <div>
      <PageHeader
        title="Education Structure"
        description="Manage the academic hierarchy — from categories down to topics"
        action={<button onClick={() => openAddModal('category')} className="btn-primary"><Plus className="h-4 w-4" /> Add Category</button>}
      />

      {/* Search + filters */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
          <input
            className="input-field pl-10"
            placeholder="Search by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-navy-300">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="h-4 w-4 rounded border-navy-600"
          />
          Show inactive
        </label>
      </div>

      {data.categories.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-8 w-8" />}
          title="No categories yet"
          description="Create your first education category to get started. For example: School Education, Competitive Exams."
          action={<button onClick={() => openAddModal('category')} className="btn-primary"><Plus className="h-4 w-4" /> Add Category</button>}
        />
      ) : filteredCategories.length === 0 ? (
        <EmptyState
          icon={<Search className="h-8 w-8" />}
          title="No results"
          description={`No categories matching "${search}"`}
        />
      ) : (
        <div className="space-y-2">
          {filteredCategories.map((cat) => {
            const catBoards = filterActive(data.boards.filter((b) => b.category_id === cat.id));
            const isExpanded = expanded.has(cat.id);
            return (
              <div key={cat.id} className="card overflow-hidden">
                <div className="flex items-center justify-between p-4 hover:bg-navy-900/40">
                  <button onClick={() => toggleExpand(cat.id)} className="flex flex-1 items-center gap-2 text-left min-w-0">
                    {isExpanded ? <ChevronDown className="h-4 w-4 text-navy-400" /> : <ChevronRight className="h-4 w-4 text-navy-400" />}
                    <Building2 className={`h-5 w-5 flex-shrink-0 ${cat.is_active ? 'text-brand-400' : 'text-navy-600'}`} />
                    <div className="min-w-0">
                      <p className={`font-semibold truncate ${cat.is_active ? 'text-white' : 'text-navy-500'}`}>{cat.name}</p>
                      {cat.description && <p className="text-xs text-navy-400 truncate">{cat.description}</p>}
                    </div>
                    {!cat.is_active && <Badge variant="neutral">inactive</Badge>}
                    <Badge variant="info">{catBoards.length} boards</Badge>
                  </button>
                  <div className="flex flex-shrink-0 gap-2">
                    <button onClick={() => openAddModal('board', cat.id)} className="rounded-lg border border-navy-700 p-1.5 text-navy-300 hover:border-brand-500 hover:text-white" title="Add Board">
                      <Plus className="h-4 w-4" />
                    </button>
                    <button onClick={() => openEditModal('category', cat as unknown as Record<string, unknown>)} className="rounded-lg border border-navy-700 p-1.5 text-navy-300 hover:border-brand-500 hover:text-white" title="Edit">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleToggleActive('category', cat.id, cat.is_active)} className="rounded-lg border border-navy-700 p-1.5 text-navy-300 hover:border-warning-500 hover:text-warning-400" title={cat.is_active ? 'Deactivate' : 'Activate'}>
                      <Power className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget({ id: cat.id, type: 'category', name: cat.name, hasChildren: catBoards.length > 0 })}
                      className="rounded-lg border border-navy-700 p-1.5 text-navy-300 hover:border-error-500 hover:text-error-400"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && catBoards.length > 0 && (
                  <div className="border-t border-navy-800">
                    {catBoards
                      .filter((b) => matchesSearch(b.name))
                      .map((board) => renderRow(board, 'board', countChildren('board', board.id), getChildLabel('board'), 0))}
                  </div>
                )}
                {isExpanded && catBoards.length === 0 && (
                  <div className="border-t border-navy-800 py-2 pl-10 text-xs text-navy-500 italic">No boards yet</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${modalForm.id ? 'Edit' : 'Add'} ${ENTITY_LABELS[modalType]}`}
      >
        {emptyForm}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete?"
        message={
          deleteTarget?.hasChildren
            ? `Are you sure you want to delete "${deleteTarget?.name}"? This will also delete all child items. Consider deactivating instead if you want to preserve child data.`
            : `Are you sure you want to delete "${deleteTarget?.name}"?`
        }
        confirmText="Delete"
        danger
      />
    </div>
  );
}
