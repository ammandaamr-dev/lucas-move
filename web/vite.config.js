import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// GitHub Pages serve o app em /lucas-move/
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: process.env.LM_BASE || '/lucas-move/',
  plugins: [react()],
  resolve: { alias: { '@shared': fileURLToPath(new URL('../shared', import.meta.url)) } },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  server: { fs: { allow: ['..'] } },
});
