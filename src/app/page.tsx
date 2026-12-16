import Link from 'next/link';
import { Logo, UniversityBadge } from '@/components/Logo';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Car,
  Clock,
  LayoutGrid,
  MapPin,
  ShieldCheck,
  Smartphone,
  TicketCheck,
  Users,
} from 'lucide-react';

export default function LandingPage() {
  const features = [
    {
      icon: TicketCheck,
      title: 'Smart Booking',
      text: 'Browse live slot maps across five campus locations and reserve compatible student or staff parking in seconds.',
    },
    {
      icon: LayoutGrid,
      title: 'Dynamic Slots & Layouts',
      text: 'Admins create slots on demand and design parking grids automatically or manually — capacity always reflects real records.',
    },
    {
      icon: Clock,
      title: '1-Minute Slot Holds',
      text: 'Fair, collision-safe holds with a visible countdown prevent double booking while you confirm.',
    },
    {
      icon: Bell,
      title: 'Expiry Confirmation',
      text: 'Simulated SMS reminders with YES/NO responses and automated seven-day vehicle restriction enforcement.',
    },
    {
      icon: BarChart3,
      title: 'Analytics & Insights',
      text: 'Utilisation trends, peak-hour identification and demand forecasting powered by historical booking data.',
    },
    {
      icon: ShieldCheck,
      title: 'Security Portal',
      text: 'Entry/exit verification, number-plate search and incident reporting for campus security teams.',
    },
  ];

  const locations = [
    'Under Anviksha Building',
    'Right-Side Anviksha Parking',
    'SOS Parking',
    'Anganva Back-Side Parking',
    'Girls Hostel Area Parking',
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-navy-700">
              Features
            </a>
            <a href="#locations" className="transition hover:text-navy-700">
              Locations
            </a>
            <a href="#how" className="transition hover:text-navy-700">
              How it works
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-secondary">
              Sign in
            </Link>
            <Link href="/register" className="btn-primary">
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-900">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'url(/hero-campus.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
          aria-hidden
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-900/95 to-navy-900/70" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <UniversityBadge light />
          <h1 className="mt-5 max-w-3xl text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
            GSFC SmartPark
          </h1>
          <p className="mt-3 max-w-2xl text-xl font-medium text-navy-200">
            Intelligent Parking. Smarter Campus.
          </p>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-navy-100/90">
            The official AI-Based Smart Parking Management System of GSFC University. Book,
            manage and monitor campus parking across five locations — built for students,
            staff, administrators and security personnel.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="btn-primary bg-accent-500 hover:bg-accent-600">
              Get started <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy-400/50 bg-navy-800/60 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
            >
              Sign in to your account
            </Link>
          </div>
          <div className="mt-12 grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
            {[
              { v: '5', l: 'Parking locations' },
              { v: '3', l: 'Vehicle categories' },
              { v: '6', l: 'Allocation groups' },
              { v: '4', l: 'Portal roles' },
            ].map((s) => (
              <div key={s.l}>
                <div className="text-3xl font-bold text-white">{s.v}</div>
                <div className="mt-1 text-sm text-navy-200">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-navy-900">
            A complete campus parking platform
          </h2>
          <p className="mt-3 text-slate-600">
            Everything the university needs to run parking operations — from dynamic slot
            design to enforcement and reporting.
          </p>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="card p-6 transition hover:shadow-pop">
              <div className="inline-flex rounded-lg bg-navy-50 p-3 text-navy-700">
                <f.icon className="h-6 w-6" aria-hidden />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-navy-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Locations */}
      <section id="locations" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="text-3xl font-bold tracking-tight text-navy-900">
                Five independent parking locations
              </h2>
              <p className="mt-3 text-slate-600">
                Each location keeps its own slot inventory, student/staff allocations,
                occupancy data and analytics — with room to add more locations later.
              </p>
            </div>
            <div className="grid w-full max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
              {locations.map((name) => (
                <div
                  key={name}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-card"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-navy-600" aria-hidden />
                  {name}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <h2 className="text-center text-3xl font-bold tracking-tight text-navy-900">
          How booking works
        </h2>
        <div className="mt-12 grid gap-8 md:grid-cols-4">
          {[
            { step: '1', title: 'Register & add a vehicle', text: 'Create a student or staff account and register your bike or car.' },
            { step: '2', title: 'Pick location & time', text: 'Choose one of five locations, your date and start/end times.' },
            { step: '3', title: 'Select a slot', text: 'The live map shows available compatible slots in green — select one and confirm.' },
            { step: '4', title: 'Park & verify', text: 'Show your digital booking confirmation; security verifies entry and exit.' },
          ].map((s) => (
            <div key={s.step} className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy-700 text-lg font-bold text-white">
                {s.step}
              </div>
              <h3 className="mt-4 font-semibold text-navy-900">{s.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-navy-900 py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-4 text-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 text-navy-100">
            <Car className="h-8 w-8" aria-hidden />
            <Users className="h-8 w-8" aria-hidden />
            <Smartphone className="h-8 w-8" aria-hidden />
          </div>
          <h2 className="max-w-2xl text-3xl font-bold text-white">
            Ready for a smarter campus commute?
          </h2>
          <p className="max-w-xl text-navy-200">
            Join GSFC SmartPark today. The same product name, logo and tagline will carry
            forward to the GSFC SmartPark mobile application.
          </p>
          <Link href="/register" className="btn-primary bg-accent-500 hover:bg-accent-600">
            Create your account <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 text-center sm:px-6 lg:px-8">
          <Logo size="sm" />
          <p className="max-w-xl text-sm text-slate-500">
            GSFC SmartPark is the official Smart Parking Management System developed for
            GSFC University. For helpline details, please contact the university
            administration.
          </p>
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} GSFC University · GSFC SmartPark · Intelligent
            Parking. Smarter Campus.
          </p>
        </div>
      </footer>
    </div>
  );
}
