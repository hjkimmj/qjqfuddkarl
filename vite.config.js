import { defineConfig } from 'vite';
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/law-study/' : '/',
  build: { outDir: 'dist', sourcemap: false }
});