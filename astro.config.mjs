// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import AstroPWA from '@vite-pwa/astro';

export default defineConfig({
  site: 'https://axonchurch.com',
  fonts: [
    {
      // Self-host Inter via Fontsource — eliminates the Google Fonts render-blocking request
      // Fonts are downloaded at build time and served from the same origin
      provider: fontProviders.fontsource(),
      name: 'Inter',
      cssVariable: '--font-inter',
      // Load only the weights actually used in the design system
      weights: [400, 500, 600, 700, 800],
      styles: ['normal'],
      // Optimized fallback prevents layout shift while font loads
      fallbacks: ['system-ui', 'sans-serif'],
    },
  ],
  // SSR mode enables dynamic Supabase data fetching at request time
  output: 'server',
  adapter: node({
    mode: 'standalone'
  }),
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/api/') && !page.includes('/admin'),
    }),
    AstroPWA({
      registerType: 'autoUpdate',
      // Only cache static assets; SSR pages are not pre-cached
      workbox: {
        navigateFallback: null,
        globPatterns: ['**/*.{css,js,png,svg,ico,woff,woff2}'],
      },
      manifest: {
        name: 'Axon Church Portal',
        short_name: 'Axon',
        description: 'Your digital ticket and attendance portal for Axon Church events.',
        display: 'standalone',
        background_color: '#0F172A',
        theme_color: '#0F172A',
        start_url: '/ticket',
        scope: '/',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      allowedHosts: true,
      host: '0.0.0.0',
    },
    ssr: {
      // Bundle all client-side packages into the SSR output instead of treating as externals
      // This is required for ESM packages like framer-motion in Astro SSR mode
      noExternal: [
        'framer-motion',
        'motion',
        'gsap',
        '@gsap/react',
        '@radix-ui/react-dialog',
        '@radix-ui/react-select',
        '@radix-ui/react-checkbox',
        '@radix-ui/react-progress',
        '@radix-ui/react-label',
        '@radix-ui/react-radio-group',
        'lucide-react',
        'clsx',
        'tailwind-merge',
        'class-variance-authority',
        'qrcode.react',
        'html5-qrcode',
      ],
    },
  },
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4321'),
  }
});
