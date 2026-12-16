'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { Alert, Field } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

type PersonType = 'student' | 'staff';

export default function RegisterPage() {
  const router = useRouter();
  const [personType, setPersonType] = useState<PersonType>('student');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const metadata: Record<string, string> = {
      full_name: fullName,
      phone,
      person_type: personType,
    };
    if (personType === 'student') metadata.enrollment_no = identifier.trim().toUpperCase();
    else metadata.staff_id = identifier.trim().toUpperCase();

    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: { data: metadata },
    });
    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }
    if (data.user) {
      setSuccess(true);
      setLoading(false);
    }
  }

  if (success) {
    return (
      <AuthShell
        title="Registration received"
        subtitle="Your GSFC SmartPark account has been created."
      >
        <Alert tone="success" title="Welcome to GSFC SmartPark">
          If email confirmation is enabled on this project, please confirm your email
          address, then sign in.
        </Alert>
        <button type="button" onClick={() => router.push('/login')} className="btn-primary mt-6 w-full">
          Continue to sign in
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your GSFC SmartPark account"
      subtitle="Register as a student or university staff member."
      footer={
        <>
          Already registered?{' '}
          <Link href="/login" className="font-semibold text-navy-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {/* Person type toggle */}
      <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
        {(['student', 'staff'] as PersonType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setPersonType(t);
              setIdentifier('');
            }}
            className={cn(
              'rounded-md px-4 py-2 text-sm font-semibold capitalize transition',
              personType === t
                ? 'bg-white text-navy-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="error" title="Registration failed">{error}</Alert>}
        <Field label="Full name" htmlFor="fullName">
          <input
            id="fullName"
            required
            className="input"
            placeholder="Enter your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </Field>
        <Field
          label={personType === 'student' ? 'Enrollment number' : 'Staff ID'}
          htmlFor="identifier"
        >
          <input
            id="identifier"
            required
            className="input uppercase"
            placeholder={personType === 'student' ? 'e.g. 21CE001' : 'e.g. GSFC-1024'}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </Field>
        <Field label="Phone number" htmlFor="phone">
          <input
            id="phone"
            required
            type="tel"
            className="input"
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field label="Email address" htmlFor="email">
          <input
            id="email"
            required
            type="email"
            className="input"
            placeholder="you@gsfcuniversity.ac.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="password" hint="Minimum 8 characters">
            <input
              id="password"
              required
              type="password"
              className="input"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirm">
            <input
              id="confirm"
              required
              type="password"
              className="input"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        </div>
        <Alert tone="info">
          Students can book <strong>student</strong> allocations only; staff can book{' '}
          <strong>staff</strong> allocations. You may register up to 2 two-wheelers and 2
          cars after signing in.
        </Alert>
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
