import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

export default defineConfig({
  base: './',
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: 'node_modules/@spotify/basic-pitch/model/*',
          dest: 'model'
        }
      ]
    })
  ],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0
  },
  test: {
    environment: 'node'
  }
});
