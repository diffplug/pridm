import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pridmApi } from './src/server/api.ts';

export default defineConfig({
  base: './',  // the Dor Tool serves the page under an unguessable path
  plugins: [react(), pridmApi()],
});
