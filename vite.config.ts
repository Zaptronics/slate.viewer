import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import pkg from './package.json' with { type: 'json' };
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Excalidraw's fonts (0.101.0): its drawings ask for ./fonts/<Family>/<file>.woff2 under
// window.EXCALIDRAW_ASSET_PATH (excalidrawHost.ts sets it to this build's assets/excalidraw/).
// They are copied as they are (their names already carry a hash), so no other site is asked.
// Xiaolai (Chinese, Japanese and Korean, 13 MB) is left out: those letters use the system's fonts.
const EXCALIDRAW_FONTS = fileURLToPath(new URL('./node_modules/@excalidraw/excalidraw/dist/prod/fonts/', import.meta.url));
// Excalidraw also lists every font again at esm.sh as a fallback: the page's Content-Security-Policy
// refuses those (and says so in the console), so the fallback is pointed at our own copy too. If
// an Excalidraw update changes that line, the build stops here rather than going quietly online.
const ESM_FALLBACK = /("ASSETS_FALLBACK_URL",)`https:\/\/esm\.sh\/[\s\S]{0,200}?\/dist\/prod\/`/;
function excalidrawFonts() {
  return {
    name: 'excalidraw-fonts',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (!id.includes('@excalidraw/excalidraw') || !code.includes('ASSETS_FALLBACK_URL')) return null;
      if (!ESM_FALLBACK.test(code)) throw new Error(`excalidraw-fonts: Excalidraw's esm.sh font fallback changed in ${id}; update ESM_FALLBACK in vite.config.ts`);
      return { code: code.replace(ESM_FALLBACK, '$1(typeof window.EXCALIDRAW_ASSET_PATH=="string"?window.EXCALIDRAW_ASSET_PATH:"/")'), map: null };
    },
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: Uint8Array }) => void }) {
      for (const family of readdirSync(EXCALIDRAW_FONTS)) {
        if (family === 'Xiaolai') continue;
        for (const file of readdirSync(join(EXCALIDRAW_FONTS, family))) {
          if (!file.endsWith('.woff2')) continue;
          this.emitFile({ type: 'asset', fileName: `assets/excalidraw/fonts/${family}/${file}`, source: readFileSync(join(EXCALIDRAW_FONTS, family, file)) });
        }
      }
    },
  };
}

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
    plugins: [svelte(), excalidrawFonts()],
    clearScreen: false,
    resolve: {
      alias: { $edition: fileURLToPath(new URL('./src/lib/edition.ts', import.meta.url)), $backend: fileURLToPath(new URL(`./src/lib/backend/${web ? 'web' : 'desktop'}.ts`, import.meta.url)),
        // Frappe Gantt's stylesheet is not in its package exports (0.101.0 Gantt view).
        'frappe-gantt-styles': fileURLToPath(new URL('./node_modules/frappe-gantt/dist/frappe-gantt.css', import.meta.url)) },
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
