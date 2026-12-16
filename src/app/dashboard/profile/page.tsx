'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner } from '@/components/ui';
import { Phone, Save, UserRound } from 'lucide-react';
import { categoryLabel, formatDate, roleLabel } from '@/lib/utils';
import type { Profile } from '@/lib/types';

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vehicleSummary, setVehicleSummary] = useState<string[]>([]);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: prof }, { data: roleRow }, { data: vehs }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
        supabase.from('registered_vehicles').select('plate_raw, category').eq('is_active', true),
      ]);
      const p = { ...(prof as Profile), role: roleRow?.role as Profile['role'] };
      setProfile(p);
      setFullName(p.full_name);
      setPhone(p.phone ?? '');
      setVehicleSummary((vehs ?? []).map((v) => `${v.plate_raw} (${categoryLabel(v.category)})`));
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error: err } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone })
      .eq('id', profile!.id);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setSaved(true);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Profile" subtitle="Manage your personal information and view your account summary." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <UserRound className="h-5 w-5 text-navy-600" aria-hidden /> Personal information
          </h2>
          <form onSubmit={save} className="mt-5 space-y-4">
            {error && <Alert tone="error" title="Save failed">{error}</Alert>}
            {saved && <Alert tone="success">Profile updated successfully.</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="fullName">
                <input
                  id="fullName"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Email" htmlFor="email">
                <input id="email" className="input bg-slate-50" value={profile?.email ?? ''} disabled />
              </Field>
              <Field label="Phone number" htmlFor="phone">
                <input
                  id="phone"
                  className="input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <Field label="Role" htmlFor="role">
                <input
                  id="role"
                  className="input bg-slate-50"
                  value={roleLabel(profile?.role ?? 'student')}
                  disabled
                />
              </Field>
            </div>
            <button type="submit" disabled={busy} className="btn-primary">
              <Save className="h-4 w-4" aria-hidden /> {busy ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="font-semibold text-navy-900">Account summary</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Account type</dt>
                <dd className="font-medium capitalize text-slate-800">{profile?.person_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">
                  {profile?.person_type === 'staff' ? 'Staff ID' : 'Enrollment number'}
                </dt>
                <dd className="font-medium text-slate-800">
                  {profile?.person_type === 'staff' ? profile?.staff_id : profile?.enrollment_no}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Member since</dt>
                <dd className="font-medium text-slate-800">{formatDate(profile?.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Registered vehicles</dt>
                <dd className="font-medium text-slate-800">
                  {vehicleSummary.length ? vehicleSummary.join(', ') : 'None yet'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="card p-6" id="helpline">
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <Phone className="h-5 w-5 text-navy-600" aria-hidden /> University helpline
            </h2>
            <p className="mt-3 text-sm text-slate-600">
              University Helpline — contact number to be provided by GSFC University
              administration. For parking emergencies, contact the campus security desk or your
              department office.
            </p>
            <p className="mt-3 text-xs text-slate-400">
              GSFC SmartPark · Intelligent Parking. Smarter Campus.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
