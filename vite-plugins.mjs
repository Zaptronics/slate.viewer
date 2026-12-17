// Build plugins the Slate Viewer site needs, shared with builds that compose it with their own
// edition (they import this file from the Slate Viewer checkout): plain JavaScript, so any Vite
// config can load it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Excalidraw's fonts (0.101.0): its drawings ask for ./fonts/<Family>/<file>.woff2 under
// window.EXCALIDRAW_ASSET_PATH (excalidrawAssets.ts sets it to this build's assets/excalidraw/).
// They are copied as they are (their names already carry a hash), so no other site is asked.
// Xiaolai (Chinese, Japanese and Korean, 13 MB) is left out: those letters use the system's fonts.
const EXCALIDRAW_FONTS = fileURLToPath(new URL('./node_modules/@excalidraw/excalidraw/dist/prod/fonts/', import.meta.url));
// Excalidraw also lists every font again at esm.sh as a fallback: the page's Content-Security-Policy
// refuses those (and says so in the console), so the fallback is pointed at our own copy too. If
// an Excalidraw update changes that line, the build stops here rather than going quietly online.
const ESM_FALLBACK = /("ASSETS_FALLBACK_URL",)`https:\/\/esm\.sh\/[\s\S]{0,200}?\/dist\/prod\/`/;

export function excalidrawFonts() {
  return {
    name: 'excalidraw-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@excalidraw/excalidraw') || !code.includes('ASSETS_FALLBACK_URL')) return null;
      if (!ESM_FALLBACK.test(code)) throw new Error(`excalidraw-fonts: Excalidraw's esm.sh font fallback changed in ${id}; update ESM_FALLBACK in vite-plugins.mjs`);
      return { code: code.replace(ESM_FALLBACK, '$1(typeof window.EXCALIDRAW_ASSET_PATH=="string"?window.EXCALIDRAW_ASSET_PATH:"/")'), map: null };
    },
    generateBundle() {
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

/** Every plugin above, for a composing build: plugins: [svelte(), ...viewerPlugins()]. */
export function viewerPlugins() {
  return [excalidrawFonts()];
}
