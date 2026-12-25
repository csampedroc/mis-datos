import preact from '@astrojs/preact';
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro';
import { defineConfig } from 'astro/config';

const WHITE = '#ffffff';
const SUN = '#ffd84d';

export default defineConfig({
  site: 'https://misdatos.ec',
  output: 'static',
  trailingSlash: 'never',
  redirects: { '/asistente': '/cuentame', '/plazos': '/respuesta' },
  build: { format: 'file', inlineStylesheets: 'never' },
  integrations: [
    preact(),
    AstroPWA({
      registerType: 'autoUpdate',
      includeManifestIcons: false,
      injectRegister: false,
      manifest: {
        name: '¿Y mis datos?',
        short_name: 'Mis datos',
        description: 'Ejerce tus derechos de protección de datos personales en Ecuador.',
        lang: 'es-EC',
        start_url: '/',
        display: 'standalone',
        background_color: WHITE,
        theme_color: SUN,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      generateSW: {
        globPatterns: ['**/*.{html,js,css,svg,png,txt,xml,woff2}'],
        navigateFallback: null,
      },
    }),
  ],
});
