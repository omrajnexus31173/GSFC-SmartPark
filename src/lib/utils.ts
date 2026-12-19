import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Normalize a vehicle number plate: uppercase alphanumeric only. */
export function normalizePlate(plate: string): string {
  return plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

/** Seconds remaining until an ISO timestamp (min 0). */
export function secondsUntil(iso: string): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

export function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function categoryLabel(v: string): string {
  return (
    { two_wheeler: 'Two-Wheeler', small_car: 'Small Car', large_car: 'Large Car' }[v] ?? v
  );
}

export function allocationLabel(v: string): string {
  return v === 'staff' ? 'Staff' : 'Student';
}

export function roleLabel(v: string): string {
  return (
    {
      super_admin: 'Super Admin',
      admin: 'Admin',
      security: 'Security',
      student: 'Student',
      staff: 'Staff',
    }[v] ?? v
  );
}

export function statusColor(status: string): string {
  const map: Record<string, string> = {
    confirmed: 'bg-green-100 text-green-800',
    completed: 'bg-navy-100 text-navy-800',
    cancelled: 'bg-red-100 text-red-800',
    no_show: 'bg-orange-100 text-orange-800',
    submitted: 'bg-blue-100 text-blue-800',
    under_review: 'bg-amber-100 text-amber-800',
    in_progress: 'bg-purple-100 text-purple-800',
    resolved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
    active: 'bg-red-100 text-red-800',
    expired: 'bg-slate-100 text-slate-700',
    overridden: 'bg-amber-100 text-amber-800',
    open: 'bg-red-100 text-red-800',
    reviewing: 'bg-amber-100 text-amber-800',
  };
  return map[status] ?? 'bg-slate-100 text-slate-700';
}

/** Combine a date "yyyy-mm-dd" and time "HH:mm" into an ISO timestamp (IST). */
export function buildISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00+05:30`).toISOString();
}

/**
 * Safe version of buildISO: returns null instead of throwing when the
 * date/time inputs are empty or invalid (an empty <input type="time"> would
 * otherwise crash every render via toISOString()).
 */
export function safeBuildISO(date: string, time: string): string | null {
  if (!date || !time) return null;
  const d = new Date(`${date}T${time}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function todayISODate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}
