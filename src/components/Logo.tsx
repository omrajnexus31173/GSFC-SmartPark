import { cn } from '@/lib/utils';

/** GSFC SmartPark logo mark (SVG badge). */
export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" alt="GSFC SmartPark logo" className={cn('h-9 w-9', className)} />
  );
}

/** Horizontal brand lockup: mark + product name + tagline. */
export function Logo({
  className,
  showTagline = true,
  light = false,
  size = 'md',
}: {
  className?: string;
  showTagline?: boolean;
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const textSizes = {
    sm: { title: 'text-base', tag: 'text-[10px]' },
    md: { title: 'text-lg', tag: 'text-xs' },
    lg: { title: 'text-2xl', tag: 'text-sm' },
  }[size];

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <LogoMark className={size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'} />
      <div className="leading-tight">
        <div
          className={cn(
            'font-bold tracking-tight',
            textSizes.title,
            light ? 'text-white' : 'text-navy-900'
          )}
        >
          GSFC SmartPark
        </div>
        {showTagline && (
          <div
            className={cn(
              'font-medium',
              textSizes.tag,
              light ? 'text-navy-200' : 'text-navy-500'
            )}
          >
            Intelligent Parking. Smarter Campus.
          </div>
        )}
      </div>
    </div>
  );
}

export function UniversityBadge({ light = false }: { light?: boolean }) {
  return (
    <span
      className={cn(
        'chip border',
        light
          ? 'border-navy-400/40 bg-navy-800/60 text-navy-100'
          : 'border-navy-200 bg-navy-50 text-navy-700'
      )}
    >
      GSFC University
    </span>
  );
}
