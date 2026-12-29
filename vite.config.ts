import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { precache } from './precache.ts';
import { splash } from './splash.tsx';

// Relative paths work at any address, including /lowdown/ on GitHub Pages.
// Set BASE_PATH=/lowdown/ to pin it instead.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), splash(), precache()],
  build: { target: 'safari16.4' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
