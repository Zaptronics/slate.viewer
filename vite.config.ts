import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import pkg from './package.json' with { type: 'json' };
// Excalidraw's self-hosted fonts (0.101.0) and other build steps a composing build needs too.
import { viewerPlugins } from './vite-plugins.mjs';

// Tauri expects a fixed dev port and must see Rust-side errors in the terminal.
// `vite build --mode web` builds the same UI for metatrash.com instead: the site API backend,
// no index.html (Metatrash writes the page) and a manifest naming the hashed files, which are
// copied into Metatrash's internal/service/web/app/ (see README, "The website build"). The web
// build uses the public edition; private additions are composed by their own build.
// pdf.js's worker (Viewer 0.67.0) is an .mjs file; it is written out as .js, the type Metatrash
// serves for the website's scripts.
const assetFileNames = (asset: { names?: string[] }) =>
  asset.names?.some(n => n.endsWith('.mjs')) ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]';

export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  return {
    plugins: [svelte(), ...viewerPlugins()],
    clearScreen: false,
    resolve: {
      alias: { $edition: fileURLToPath(new URL('./src/lib/edition.ts', import.meta.url)), $backend: fileURLToPath(new URL(`./src/lib/backend/${web ? 'web' : 'desktop'}.ts`, import.meta.url)) },
    },
    define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version) },
    server: {
      port: 1420,
      strictPort: true,
      watch: { ignored: ['**/src-tauri/**'] },
    },
    build: web
      ? {
          target: 'es2022',
          outDir: 'dist-web',
          emptyOutDir: true,
          manifest: true,
          copyPublicDir: false,
          rollupOptions: { input: { main: 'src/main.ts' }, output: { assetFileNames } },
        }
      : { target: 'es2022', rollupOptions: { output: { assetFileNames } } },
    base: web ? '/app/' : '/',
  };
});
