import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' gjør at appen virker både lokalt og på GitHub Pages (under /BridgeTrainer/).
export default defineConfig({
  base: './',
  plugins: [react()],
});
