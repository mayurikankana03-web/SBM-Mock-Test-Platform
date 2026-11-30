import { useState } from 'react';
import { Link } from 'react-router-dom';
import { User, Mail, Phone, Save, Award, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { PageHeader, Badge } from '@/components/ui';

export default function StudentProfile() {
  const { profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    bio: profile?.bio ?? '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: form.full_name,
        phone: form.phone,
        bio: form.bio,
      })
      .eq('id', profile.id);

    setSaving(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refreshProfile();
    toast('Profile updated successfully', 'success');
  };

  if (!profile) return null;

  const initials = profile.full_name
    .split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase() || profile.email[0].toUpperCase();

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Profile" description="Manage your account information" />

      {/* Profile header */}
      <div className="card mb-6 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-xl font-bold text-white">
            {initials}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{profile.full_name}</h2>
            <p className="text-sm text-navy-400">{profile.email}</p>
            <div className="mt-2 flex gap-2">
              <Badge variant="info">Student</Badge>
              <Badge variant={profile.subscription_status ? 'success' : 'neutral'}>
                {profile.subscription_status ? <><Sparkles className="h-3 w-3" /> Premium</> : 'Free Plan'}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Edit form */}
      <div className="card p-6">
        <h3 className="mb-4 font-semibold text-white">Edit Information</h3>
        <div className="space-y-4">
          <div>
            <label className="input-label">Full Name</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input
                className="input-field pl-10"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="input-label">Email (read-only)</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input className="input-field pl-10 opacity-60" value={profile.email} disabled />
            </div>
          </div>
          <div>
            <label className="input-label">Phone</label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input
                className="input-field pl-10"
                placeholder="Your phone number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="input-label">Bio</label>
            <textarea
              rows={3}
              className="input-field resize-none"
              placeholder="Tell us about yourself"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </div>
          <div className="flex justify-end pt-2">
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Changes'} <Save className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Subscription info */}
      <div className="card mt-6 p-6">
        <div className="flex items-center gap-3">
          <Award className="h-6 w-6 text-brand-400" />
          <div>
            <h3 className="font-semibold text-white">Subscription Status</h3>
            <p className="text-sm text-navy-400">
              {profile.subscription_status
                ? 'You have premium access to all tests and features.'
                : 'You are on the free plan. Upgrade to access premium tests.'}
            </p>
          </div>
          <Link to="/student/plans" className="btn-secondary ml-auto text-xs">
            {profile.subscription_status ? 'Manage plan' : 'View plans'}
          </Link>
        </div>
      </div>
    </div>
  );
}
