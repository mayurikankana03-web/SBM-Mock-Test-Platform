import { useEffect, useState, useCallback } from 'react';
import { Package as PackageIcon, Plus, Pencil, Trash2, Star, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatINR, formatDuration } from '@/lib/format';
import type { Package } from '@/types/database';

interface FormState {
  name: string;
  description: string;
  price: string;
  duration_days: string;
  subject_limit: string;
  features: string;
  is_popular: boolean;
  is_active: boolean;
  display_order: string;
}

const emptyForm: FormState = {
  name: '', description: '', price: '', duration_days: '30', subject_limit: '', features: '',
  is_popular: false, is_active: true, display_order: '0',
};

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export default function AdminPackages() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [packages, setPackages] = useState<Package[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Package | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Package | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('packages').select('*').order('display_order').order('price');
    setPackages((data as Package[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, display_order: String(packages.length + 1) });
    setOpen(true);
  };

  const openEdit = (p: Package) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description,
      price: String(p.price),
      duration_days: String(p.duration_days),
      subject_limit: p.subject_limit === null ? '' : String(p.subject_limit),
      features: (p.features ?? []).join('\n'),
      is_popular: p.is_popular,
      is_active: p.is_active,
      display_order: String(p.display_order),
    });
    setOpen(true);
  };

  const handleSave = async () => {
    const price = Number(form.price);
    const days = parseInt(form.duration_days, 10);
    if (!form.name.trim()) return toast('Package name is required', 'error');
    if (Number.isNaN(price) || price < 0) return toast('Enter a valid price', 'error');
    if (!days || days < 1) return toast('Duration must be at least 1 day', 'error');

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      price,
      duration_days: days,
      subject_limit: form.subject_limit ? parseInt(form.subject_limit, 10) : null,
      features: form.features.split('\n').map((f) => f.trim()).filter(Boolean),
      is_popular: form.is_popular,
      is_active: form.is_active,
      display_order: parseInt(form.display_order, 10) || 0,
    };

    const { error } = editing
      ? await supabase.from('packages').update(payload).eq('id', editing.id)
      : await supabase.from('packages').insert({ ...payload, slug: `${slugify(payload.name)}-${Math.random().toString(36).slice(2, 6)}` });

    setSaving(false);
    if (error) return toast(error.message, 'error');
    toast(editing ? 'Package updated' : 'Package created', 'success');
    setOpen(false);
    fetchData();
  };

  const toggleActive = async (p: Package) => {
    const { error } = await supabase.from('packages').update({ is_active: !p.is_active }).eq('id', p.id);
    if (error) return toast(error.message, 'error');
    toast(p.is_active ? 'Package hidden from students' : 'Package is now visible', 'success');
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('packages').delete().eq('id', deleteTarget.id);
    if (error) return toast(error.message, 'error');
    toast('Package deleted', 'success');
    fetchData();
  };

  return (
    <div>
      <PageHeader
        title="Packages"
        description="Manage subscription packages and pricing plans"
        action={<button onClick={openNew} className="btn-primary"><Plus className="h-4 w-4" /> Add Package</button>}
      />

      {loading ? (
        <CardSpinner />
      ) : packages.length === 0 ? (
        <EmptyState
          icon={<PackageIcon className="h-8 w-8" />}
          title="No packages yet"
          description="Create your first subscription package so students can upgrade."
          action={<button onClick={openNew} className="btn-primary"><Plus className="h-4 w-4" /> Add Package</button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {packages.map((p) => (
            <div key={p.id} className={`card flex flex-col p-5 ${!p.is_active ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">{p.name}</h3>
                  <p className="mt-0.5 text-xs text-navy-400">
                    {formatDuration(p.duration_days)} access · {p.subject_limit ? `any ${p.subject_limit} subject${p.subject_limit > 1 ? 's' : ''}` : 'all subjects'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {p.is_popular && <Badge variant="info"><Star className="h-3 w-3" /> Popular</Badge>}
                  <Badge variant={p.is_active ? 'success' : 'neutral'}>{p.is_active ? 'Active' : 'Hidden'}</Badge>
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-white">{formatINR(p.price)}</p>
              {p.description && <p className="mt-2 text-sm text-navy-400">{p.description}</p>}
              <ul className="mt-4 flex-1 space-y-1.5">
                {(p.features ?? []).map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-navy-300">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-400" /> <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex items-center gap-2 border-t border-navy-800 pt-4">
                <button onClick={() => openEdit(p)} className="btn-secondary flex-1 text-xs"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                <button onClick={() => toggleActive(p)} className="btn-ghost text-xs">{p.is_active ? 'Hide' : 'Show'}</button>
                <button onClick={() => setDeleteTarget(p)} className="btn-ghost text-error-400 hover:text-error-400"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Package' : 'New Package'} size="lg">
        <div className="space-y-4">
          <div>
            <label className="input-label">Name</label>
            <input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Premium Monthly" />
          </div>
          <div>
            <label className="input-label">Description</label>
            <input className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="input-label">Price (₹)</label>
              <input type="number" min={0} className="input-field" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div>
              <label className="input-label">Duration (days)</label>
              <input type="number" min={1} className="input-field" value={form.duration_days} onChange={(e) => setForm({ ...form, duration_days: e.target.value })} />
            </div>
            <div>
              <label className="input-label">Display order</label>
              <input type="number" className="input-field" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="input-label">Subjects included</label>
            <select
              className="input-field"
              value={form.subject_limit}
              onChange={(e) => setForm({ ...form, subject_limit: e.target.value })}
            >
              <option value="">All subjects</option>
              <option value="1">Any 1 subject (student chooses)</option>
              <option value="2">Any 2 subjects</option>
              <option value="3">Any 3 subjects</option>
              <option value="4">Any 4 subjects</option>
              <option value="5">Any 5 subjects</option>
            </select>
          </div>
          <div>
            <label className="input-label">Features (one per line)</label>
            <textarea rows={5} className="input-field resize-none" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm text-navy-200">
              <input type="checkbox" checked={form.is_popular} onChange={(e) => setForm({ ...form, is_popular: e.target.checked })} /> Mark as most popular
            </label>
            <label className="flex items-center gap-2 text-sm text-navy-200">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Visible to students
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Package'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete package"
        message={`Delete "${deleteTarget?.name}"? Existing subscriptions and payment history are kept. Consider hiding it instead.`}
        confirmText="Delete"
        danger
      />
    </div>
  );
}
