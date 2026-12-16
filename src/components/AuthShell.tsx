import Link from 'next/link';
import { Logo, UniversityBadge } from '@/components/Logo';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Brand panel */}
      <div className="relative hidden w-1/2 overflow-hidden bg-navy-900 lg:block">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'url(/hero-campus.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
          aria-hidden
        />
        <div className="absolute inset-0 bg-gradient-to-br from-navy-950 via-navy-900/95 to-navy-800/80" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link href="/">
            <Logo light size="lg" />
          </Link>
          <div>
            <UniversityBadge light />
            <h2 className="mt-4 max-w-md text-3xl font-bold leading-snug text-white">
              Intelligent Parking. Smarter Campus.
            </h2>
            <p className="mt-4 max-w-md text-navy-200">
              The official AI-Based Smart Parking Management System of GSFC University —
              five locations, dynamic slots, secure booking and campus-wide enforcement.
            </p>
          </div>
          <p className="text-sm text-navy-300">
            © {new Date().getFullYear()} GSFC University · GSFC SmartPark
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex w-full flex-col justify-center px-4 py-12 sm:px-8 lg:w-1/2">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link href="/">
              <Logo />
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
