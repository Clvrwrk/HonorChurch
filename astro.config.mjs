// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://axonchurch.com',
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
      ],
    },
  },
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4321'),
  }
});
