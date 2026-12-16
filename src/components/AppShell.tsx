'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import {
  Bell,
  Building2,
  CalendarCheck,
  Car,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Phone,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  TicketCheck,
  Users,
  UserRound,
  X,
} from 'lucide-react';

type Role = 'super_admin' | 'admin' | 'security' | 'student' | 'staff';

const NAV: Record<string, { href: string; label: string; icon: React.ElementType }[]> = {
  user: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/dashboard/book', label: 'Book Parking', icon: TicketCheck },
    { href: '/dashboard/bookings', label: 'My Bookings', icon: CalendarCheck },
    { href: '/dashboard/vehicles', label: 'My Vehicles', icon: Car },
    { href: '/dashboard/complaints', label: 'Complaints', icon: MessageSquareWarning },
    { href: '/dashboard/restrictions', label: 'Restrictions', icon: ShieldAlert },
    { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
    { href: '/dashboard/profile', label: 'Profile', icon: UserRound },
  ],
  admin: [
    { href: '/admin', label: 'Overview', icon: Gauge },
    { href: '/admin/locations', label: 'Locations', icon: MapPin },
    { href: '/admin/slots', label: 'Parking Slots', icon: LayoutGrid },
    { href: '/admin/layout', label: 'Layout Designer', icon: Building2 },
    { href: '/admin/users', label: 'Users', icon: Users },
    { href: '/admin/vehicles', label: 'Vehicles', icon: Car },
    { href: '/admin/bookings', label: 'Bookings', icon: CalendarCheck },
    { href: '/admin/cancellations', label: 'Cancellations', icon: X },
    { href: '/admin/restrictions', label: 'Restrictions', icon: ShieldAlert },
    { href: '/admin/complaints', label: 'Complaints', icon: MessageSquareWarning },
    { href: '/admin/sms', label: 'SMS Centre', icon: Siren },
    { href: '/admin/policies', label: 'Policies', icon: Settings },
    { href: '/admin/reports', label: 'Reports & Insights', icon: ScrollText },
    { href: '/admin/accounts', label: 'Staff Accounts', icon: ShieldCheck },
  ],
  security: [
    { href: '/security', label: 'Verification', icon: ShieldCheck },
    { href: '/security/search', label: 'Plate & Booking Search', icon: Search },
    { href: '/security/incidents', label: 'Incidents & Reports', icon: Siren },
    { href: '/security/logs', label: 'Entry / Exit Logs', icon: ClipboardList },
  ],
};

export function AppShell({
  role,
  userName,
  children,
}: {
  role: Role;
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const section: 'admin' | 'security' | 'user' =
    role === 'super_admin' || role === 'admin' ? 'admin' : role === 'security' ? 'security' : 'user';
  const items = NAV[section];

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function loadUnread() {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false);
      if (mounted) setUnread(count ?? 0);
    }
    loadUnread();

    const channel = supabase
      .channel('notifications-unread')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => loadUnread()
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-navy-800 px-5 py-5">
        <Logo light size="sm" />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const active =
            item.href === `/${section === 'user' ? 'dashboard' : section}`
              ? pathname === item.href
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                active
                  ? 'bg-navy-700 text-white'
                  : 'text-navy-100 hover:bg-navy-800 hover:text-white'
              )}
            >
              <item.icon className="h-4.5 w-4.5 h-[18px] w-[18px]" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-navy-800 px-4 py-4">
        <div className="mb-3">
          <p className="truncate text-sm font-semibold text-white">{userName}</p>
          <p className="text-xs capitalize text-navy-300">{role.replace('_', ' ')}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-navy-100 transition hover:bg-navy-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-900 lg:block">
        {sidebar}
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-navy-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 left-0 w-72 bg-navy-900 shadow-pop">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 lg:flex">
              <span className="font-semibold text-navy-800">GSFC SmartPark</span>
              <span className="text-slate-300">|</span>
              <span>GSFC University</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/dashboard/profile#helpline"
              className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 sm:flex"
            >
              <Phone className="h-4 w-4 text-navy-600" aria-hidden /> Helpline
            </a>
            <Link
              href="/dashboard/notifications"
              className="relative rounded-lg p-2 text-slate-600 transition hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-center text-xs text-slate-400">
          GSFC SmartPark · Intelligent Parking. Smarter Campus. · Official Smart Parking
          Management System of GSFC University
        </footer>
      </div>
    </div>
  );
}
