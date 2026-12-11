import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const base = '/poker/';

export default defineConfig({
  base,
  root: 'client',
  publicDir: '../public',
  envDir: '..',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      [`${base}api/room`]: {
        target: 'http://127.0.0.1:8787',
        rewrite: path => path.slice(base.length - 1),
      },
    },
  },
});
