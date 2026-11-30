import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Mail, MapPin, Phone, Send, MessageSquare } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

export default function Contact() {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const [info, setInfo] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase
      .from('site_settings')
      .select('key, value')
      .in('key', ['contact_email', 'contact_phone', 'contact_address'])
      .then(({ data }) => {
        const map: Record<string, string> = {};
        ((data as { key: string; value: string }[] | null) ?? []).forEach((row) => { map[row.key] = row.value; });
        setInfo(map);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.from('contact_messages').insert({
      name: form.name.trim(),
      email: form.email.trim(),
      subject: form.subject.trim(),
      message: form.message.trim(),
    });
    setSubmitting(false);
    if (error) {
      toast('Could not send your message. Please check the details and try again.', 'error');
      return;
    }
    toast('Message sent! We will get back to you soon.', 'success');
    setForm({ name: '', email: '', subject: '', message: '' });
  };

  const contactCards = [
    { icon: Mail, label: 'Email', value: info.contact_email },
    { icon: Phone, label: 'Phone', value: info.contact_phone },
    { icon: MapPin, label: 'Location', value: info.contact_address },
  ].filter((c) => !!c.value);

  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm font-medium text-brand-300">
          <MessageSquare className="h-4 w-4" />
          Contact
        </div>
        <h1 className="text-4xl font-bold text-white">Get in Touch</h1>
        <p className="mt-4 text-navy-400">
          Have questions? We're here to help. Reach out and we'll respond as soon as possible.
        </p>
      </div>

      <div className="mt-12 grid gap-8 lg:grid-cols-3">
        <div className="space-y-4">
          {contactCards.map((item) => (
            <div key={item.label} className="card p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-brand-500/10 p-2.5 text-brand-400">
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-navy-400">{item.label}</p>
                  <p className="text-sm font-medium text-white">{item.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="card space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="input-label">Name</label>
                <input
                  className="input-field"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="input-label">Email</label>
                <input
                  type="email"
                  className="input-field"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <label className="input-label">Subject</label>
              <input
                className="input-field"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="input-label">Message</label>
              <textarea
                rows={5}
                className="input-field resize-none"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                required
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? 'Sending...' : 'Send Message'}
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
