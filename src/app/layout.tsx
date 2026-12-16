import type { Metadata, Viewport } from 'next';
import './globals.css';
import { BRAND } from '@/lib/constants';

export const metadata: Metadata = {
  title: {
    default: 'GSFC SmartPark | GSFC University',
    template: '%s | GSFC SmartPark',
  },
  description: BRAND.description,
  applicationName: BRAND.name,
  keywords: [
    'GSFC SmartPark',
    'GSFC University',
    'smart parking',
    'campus parking',
    'parking management',
    'Intelligent Parking. Smarter Campus.',
  ],
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    other: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: BRAND.name,
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'GSFC SmartPark | GSFC University',
    description: `${BRAND.tagline} — ${BRAND.description}`,
    siteName: BRAND.name,
    type: 'website',
    images: [{ url: '/icon-512.png', width: 512, height: 512 }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0d2242',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
