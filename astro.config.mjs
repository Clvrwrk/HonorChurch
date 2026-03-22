// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import node from '@astrojs/node';

export default defineConfig({
  // SSR mode enables dynamic Supabase data fetching at request time
  output: 'server',
  adapter: node({
    mode: 'standalone'
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    server: {
      allowedHosts: true,
      host: '0.0.0.0',
    },
    ssr: {
      // Bundle all client-side packages into the SSR output instead of treating as externals
      noExternal: [
        'framer-motion',
        'gsap',
        '@radix-ui/react-dialog',
        '@radix-ui/react-select',
        '@radix-ui/react-checkbox',
        '@radix-ui/react-progress',
        '@radix-ui/react-label',
        '@radix-ui/react-radio-group',
        'lucide-react',
        'clsx',
        'tailwind-merge',
      ],
    },
    optimizeDeps: {
      include: [
        'framer-motion',
        'gsap',
        '@radix-ui/react-dialog',
        '@radix-ui/react-select',
        '@radix-ui/react-checkbox',
        '@radix-ui/react-progress',
        '@radix-ui/react-label',
        '@radix-ui/react-radio-group',
        'lucide-react',
      ],
    },
  },
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4321'),
  }
});
