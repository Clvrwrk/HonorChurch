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
    }
  },
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4321'),
  }
});
