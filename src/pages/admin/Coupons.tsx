import { useEffect, useState, useCallback } from 'react';
import { Ticket, Plus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, Badge, ConfirmDialog } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import { formatINR, formatDate } from '@/lib/format';
import type { Coupon, Package } from '@/types/database';

interface FormState {
  code: string;
  description: string;
  discount_type: 'percent' | 'flat';
  discount_value: string;
  max_uses: string;
  valid_until: string;
  package_id: string;
  is_active: boolean;
}

const emptyForm: FormState = {
  code: '', description: '', discount_type: 'percent', discount_value: '',
  max_uses: '', valid_until: '', package_id: '', is_active: true,
};

function couponState(c: Coupon): { label: string; variant: 'success' | 'warning' | 'error' | 'neutral' } {
  if (!c.is_active) return { label: 'Disabled', variant: 'neutral' };
  if (c.valid_until && new Date(c.valid_until) < new Date()) return { label: 'Expired', variant: 'error' };
  if (c.max_uses !== null && c.used_count >= c.max_uses) return { label: 'Used up', variant: 'warning' };
  return { label: 'Active', variant: 'success' };
}

export default function AdminCoupons() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [c, p] = await Promise.all([
      supabase.from('coupons').select('*').order('created_at', { ascending: false }),
      supabase.from('packages').select('*').order('display_order'),
    ]);
    setCoupons((c.data as Coupon[]) ?? []);
    setPackages((p.data as Package[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openNew = () => { setEditing(null); setForm(emptyForm); setOpen(true); };

  const openEdit = (c: Coupon) => {
    setEditing(c);
    setForm({
      code: c.code,
      description: c.description,
      discount_type: c.discount_type,
      discount_value: String(c.discount_value),
      max_uses: c.max_uses === null ? '' : String(c.max_uses),
      valid_until: c.valid_until ? c.valid_until.slice(0, 10) : '',
      package_id: c.package_id ?? '',
      is_active: c.is_active,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    const value = Number(form.discount_value);
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return toast('Code must be 3–20 letters, numbers, - or _', 'error');
    if (!value || value <= 0) return toast('Enter a discount value', 'error');
    if (form.discount_type === 'percent' && value > 100) return toast('Percent discount cannot exceed 100', 'error');

    setSaving(true);
    const payload = {
      code,
      description: form.description.trim(),
      discount_type: form.discount_type,
      discount_value: value,
      max_uses: form.max_uses ? parseInt(form.max_uses, 10) : null,
      valid_until: form.valid_until ? new Date(`${form.valid_until}T23:59:59`).toISOString() : null,
      package_id: form.package_id || null,
      is_active: form.is_active,
    };

    const { error } = editing
      ? await supabase.from('coupons').update(payload).eq('id', editing.id)
      : await supabase.from('coupons').insert(payload);

    setSaving(false);
    if (error) {
      return toast(error.message.includes('coupons_code_upper_key') ? 'That coupon code already exists' : error.message, 'error');
    }
    toast(editing ? 'Coupon updated' : 'Coupon created', 'success');
    setOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('coupons').delete().eq('id', deleteTarget.id);
    if (error) return toast(error.message, 'error');
    toast('Coupon deleted', 'success');
    fetchData();
  };

  const packageName = (id: string | null) => packages.find((p) => p.id === id)?.name ?? 'All packages';

  return (
    <div>
      <PageHeader
        title="Coupons"
        description="Create and manage discount coupons"
        action={<button onClick={openNew} className="btn-primary"><Plus className="h-4 w-4" /> Add Coupon</button>}
      />

      {loading ? (
        <CardSpinner />
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={<Ticket className="h-8 w-8" />}
          title="No coupons yet"
          description="Create a coupon code to offer discounts on packages."
          action={<button onClick={openNew} className="btn-primary"><Plus className="h-4 w-4" /> Add Coupon</button>}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-left text-xs text-navy-400">
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Discount</th>
                  <th className="px-4 py-3 font-medium">Applies to</th>
                  <th className="px-4 py-3 font-medium">Usage</th>
                  <th className="px-4 py-3 font-medium">Expires</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const st = couponState(c);
                  return (
                    <tr key={c.id} className="border-b border-navy-800/50 hover:bg-navy-900/30">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-white">{c.code}</p>
                        {c.description && <p className="text-xs text-navy-400">{c.description}</p>}
                      </td>
                      <td className="px-4 py-3 text-navy-200">
                        {c.discount_type === 'percent' ? `${c.discount_value}% off` : `${formatINR(c.discount_value)} off`}
                      </td>
                      <td className="px-4 py-3 text-navy-300">{packageName(c.package_id)}</td>
                      <td className="px-4 py-3 text-navy-300">{c.used_count}{c.max_uses !== null ? ` / ${c.max_uses}` : ''}</td>
                      <td className="px-4 py-3 text-navy-300">{c.valid_until ? formatDate(c.valid_until) : 'Never'}</td>
                      <td className="px-4 py-3"><Badge variant={st.variant}>{st.label}</Badge></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => openEdit(c)} className="btn-ghost px-2"><Pencil className="h-4 w-4" /></button>
                          <button onClick={() => setDeleteTarget(c)} className="btn-ghost px-2 text-error-400 hover:text-error-400"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Coupon' : 'New Coupon'}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Code</label>
              <input className="input-field font-mono uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WELCOME20" />
            </div>
            <div>
              <label className="input-label">Applies to</label>
              <select className="input-field" value={form.package_id} onChange={(e) => setForm({ ...form, package_id: e.target.value })}>
                <option value="">All packages</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="input-label">Description</label>
            <input className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">Discount type</label>
              <select className="input-field" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as 'percent' | 'flat' })}>
                <option value="percent">Percentage (%)</option>
                <option value="flat">Flat amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="input-label">Value</label>
              <input type="number" min={1} className="input-field" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} />
            </div>
            <div>
              <label className="input-label">Max uses (blank = unlimited)</label>
              <input type="number" min={1} className="input-field" value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: e.target.value })} />
            </div>
            <div>
              <label className="input-label">Valid until (optional)</label>
              <input type="date" className="input-field" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-navy-200">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Coupon is active
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Coupon'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete coupon"
        message={`Delete coupon ${deleteTarget?.code}? Past payments that used it are kept.`}
        confirmText="Delete"
        danger
      />
    </div>
  );
}
