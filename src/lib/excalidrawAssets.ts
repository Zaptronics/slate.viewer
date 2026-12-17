// Where Excalidraw finds its fonts (0.101.0): this build's own assets/excalidraw/ (vite.config.ts
// copies them there; the website serves /app/assets/). Imported before Excalidraw itself, which
// reads window.EXCALIDRAW_ASSET_PATH as it loads: set later, every font would be asked of esm.sh,
// which the page's Content-Security-Policy refuses.
declare global {
  interface Window { EXCALIDRAW_ASSET_PATH?: string | string[] }
}

window.EXCALIDRAW_ASSET_PATH = new URL('excalidraw/', new URL(/* @vite-ignore */ './', import.meta.url)).toString();

export {};
