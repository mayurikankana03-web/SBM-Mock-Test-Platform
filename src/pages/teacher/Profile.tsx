import { useState } from 'react';
import { User, Mail, Save, Clock, Award, Briefcase } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { PageHeader, Badge } from '@/components/ui';

export default function TeacherProfile() {
  const { profile, teacherProfile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    bio: profile?.bio ?? '',
    qualifications: teacherProfile?.qualifications ?? '',
    specialization: teacherProfile?.specialization ?? '',
    experience_years: teacherProfile?.experience_years ?? 0,
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!profile || !teacherProfile) return;
    setSaving(true);

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ full_name: form.full_name, phone: form.phone, bio: form.bio })
      .eq('id', profile.id);

    const { error: tpError } = await supabase
      .from('teacher_profiles')
      .update({
        qualifications: form.qualifications,
        specialization: form.specialization,
        experience_years: form.experience_years,
      })
      .eq('user_id', profile.id);

    setSaving(false);

    if (profileError || tpError) {
      toast(profileError?.message ?? tpError?.message ?? 'Failed to update', 'error');
      return;
    }

    await refreshProfile();
    toast('Profile updated successfully', 'success');
  };

  if (!profile) return null;

  const initials = profile.full_name
    .split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase() || profile.email[0].toUpperCase();

  const statusVariant = teacherProfile?.status === 'approved' ? 'success' :
    teacherProfile?.status === 'pending' ? 'warning' :
    teacherProfile?.status === 'rejected' ? 'error' : 'error';

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Profile" description="Manage your teacher account" />

      {/* Status banner */}
      {teacherProfile && teacherProfile.status !== 'approved' && (
        <div className={`mb-6 rounded-lg border p-4 ${
          teacherProfile.status === 'pending' ? 'border-warning-500/30 bg-warning-500/10' :
          'border-error-500/30 bg-error-500/10'
        }`}>
          <p className={`text-sm font-medium ${
            teacherProfile.status === 'pending' ? 'text-warning-400' : 'text-error-400'
          }`}>
            {teacherProfile.status === 'pending' && 'Your teacher application is pending admin approval.'}
            {teacherProfile.status === 'rejected' && `Your application was rejected. ${teacherProfile.rejection_reason}`}
            {teacherProfile.status === 'suspended' && 'Your account has been suspended. Please contact support.'}
          </p>
        </div>
      )}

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
              <Badge variant="info">Teacher</Badge>
              <Badge variant={statusVariant}>{teacherProfile?.status ?? 'pending'}</Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Edit form */}
      <div className="card p-6">
        <h3 className="mb-4 font-semibold text-white">Personal Information</h3>
        <div className="space-y-4">
          <div>
            <label className="input-label">Full Name</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input className="input-field pl-10" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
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
            <input className="input-field" placeholder="Phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Bio</label>
            <textarea rows={2} className="input-field resize-none" placeholder="About you" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
        </div>
      </div>

      {/* Teacher info */}
      <div className="card mt-6 p-6">
        <h3 className="mb-4 font-semibold text-white">Teacher Information</h3>
        <div className="space-y-4">
          <div>
            <label className="input-label">Qualifications</label>
            <div className="relative">
              <Award className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input className="input-field pl-10" placeholder="M.Sc, B.Ed..." value={form.qualifications} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="input-label">Specialization</label>
            <div className="relative">
              <Briefcase className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input className="input-field pl-10" placeholder="Mathematics, Science..." value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="input-label">Years of Experience</label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" />
              <input type="number" min="0" className="input-field pl-10" value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: parseInt(e.target.value) || 0 })} />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? 'Saving...' : 'Save Changes'} <Save className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
