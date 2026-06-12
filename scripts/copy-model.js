/**
 * postinstall script — copies the Basic Pitch model files
 * from node_modules to public/model/ so they're available
 * at build time and in dev mode.
 */
import { cpSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = resolve(__dirname, '..', 'node_modules', '@spotify', 'basic-pitch', 'model');
const dest = resolve(__dirname, '..', 'public', 'model');

if (existsSync(src)) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log('✓ Basic Pitch model files copied to public/model/');
} else {
  console.log('⚠ Basic Pitch model not found in node_modules — skipping copy.');
  console.log('  (This is normal on first install; model will be copied by vite-plugin-static-copy at build time.)');
}
