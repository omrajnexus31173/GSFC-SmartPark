import type { MetadataRoute } from 'next';

/**
 * Web app manifest — the same product name, logo and tagline are shared
 * with the future GSFC SmartPark Android/iOS application.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GSFC SmartPark | GSFC University',
    short_name: 'GSFC SmartPark',
    description: 'Intelligent Parking. Smarter Campus.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0d2242',
    theme_color: '#0d2242',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
