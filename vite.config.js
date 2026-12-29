import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const stub = (name) => fileURLToPath(new URL(`./src/globe/stubs/${name}`, import.meta.url));

export default defineConfig({
  // Relative base: the same build works on a root domain and under /<repository>/ on GitHub Pages.
  base: './',
  resolve: {
    alias: {
      // three-globe imports the WebGPU build only for its GPU heatmap layer, which we never use.
      // Stubbing it keeps a second renderer out of the bundle.
      'three/webgpu': stub('three-webgpu.js'),
      'three/tsl': stub('three-tsl.js')
    },
    dedupe: ['three']
  },
  build: {
    target: 'es2022',
    // The 3D chunk is loaded lazily after the interface is already usable.
    chunkSizeWarningLimit: 1500
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'] }
});
