import { useEffect, useState } from 'react';
import { Settings, Shield, CreditCard, Mail, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/ui/Toast';
import { PageHeader } from '@/components/ui';
import { CardSpinner } from '@/components/ui/Spinner';

const FIELDS: { key: string; label: string; hint?: string; multiline?: boolean; group: 'site' | 'contact' | 'payment' }[] = [
  { key: 'site_name', label: 'Website name', group: 'site' },
  { key: 'contact_email', label: 'Support email', group: 'contact' },
  { key: 'contact_phone', label: 'Support phone', group: 'contact' },
  { key: 'contact_address', label: 'Address / location', group: 'contact' },
  { key: 'payment_upi_id', label: 'UPI ID', hint: 'Shown to students at checkout. Example: name@upi', group: 'payment' },
  { key: 'payment_payee_name', label: 'Payee name', group: 'payment' },
  { key: 'payment_instructions', label: 'Payment instructions', multiline: true, hint: 'Short note shown under the payment steps', group: 'payment' },
];

export default function AdminSettings() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase.from('site_settings').select('key, value').then(({ data }) => {
      const map: Record<string, string> = {};
      ((data as { key: string; value: string }[] | null) ?? []).forEach((r) => { map[r.key] = r.value; });
      setValues(map);
      setLoading(false);
    });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    const rows = FIELDS.map((f) => ({
      key: f.key,
      value: (values[f.key] ?? '').trim(),
      updated_by: auth.user?.id ?? null,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' });
    setSaving(false);
    if (error) return toast(error.message, 'error');
    toast('Settings saved', 'success');
  };

  if (loading) return <CardSpinner />;

  const renderGroup = (group: 'site' | 'contact' | 'payment') => (
    <div className="space-y-4">
      {FIELDS.filter((f) => f.group === group).map((f) => (
        <div key={f.key}>
          <label className="input-label">{f.label}</label>
          {f.multiline ? (
            <textarea rows={3} className="input-field resize-none" value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          ) : (
            <input className="input-field" value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          )}
          {f.hint && <p className="mt-1 text-xs text-navy-500">{f.hint}</p>}
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Settings"
        description="Website, contact and payment details"
        action={<button onClick={handleSave} disabled={saving} className="btn-primary"><Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save'}</button>}
      />

      <div className="space-y-4">
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-3"><Settings className="h-5 w-5 text-brand-400" /><h3 className="font-semibold text-white">Website</h3></div>
          {renderGroup('site')}
        </div>
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-3"><Mail className="h-5 w-5 text-brand-400" /><h3 className="font-semibold text-white">Contact details</h3></div>
          {renderGroup('contact')}
        </div>
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-3"><CreditCard className="h-5 w-5 text-accent-400" /><h3 className="font-semibold text-white">Payments (manual UPI)</h3></div>
          {renderGroup('payment')}
          <p className="mt-4 text-xs text-navy-500">Payment settings are visible to signed-in students only. Online gateways (such as Razorpay) are not connected.</p>
        </div>
        <div className="card p-6">
          <div className="mb-3 flex items-center gap-3"><Shield className="h-5 w-5 text-success-400" /><h3 className="font-semibold text-white">Security</h3></div>
          <p className="text-sm text-navy-400">
            Scoring, attempt limits, the test timer, coupons, prices and premium access are all checked inside the database. Admin accounts cannot be created from the public sign-up page.
          </p>
        </div>
      </div>
    </div>
  );
}
