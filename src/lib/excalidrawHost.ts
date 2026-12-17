// The Excalidraw editor (0.101.0), loaded only when a drawing is shown: React, Excalidraw and its
// stylesheet come in their own chunk (DrawingView imports this file with import()). Excalidraw's
// fonts are the app's own files (assets/excalidraw/fonts/, copied by vite.config.ts), so nothing
// is fetched from another site and the page's Content-Security-Policy stays as it is.
import './excalidrawAssets'; // also set by DrawingView, before this chunk's imports run
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Excalidraw, MainMenu, convertToExcalidrawElements, restoreElements, CaptureUpdateAction } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { needsCompleting, sceneSignature, type DrawingScene } from './excalidraw';

export interface DrawingOptions {
  scene: DrawingScene;
  editable: boolean;
  theme: 'light' | 'dark';
  /** Pictures a .excalidraw.md links ([[picture.png]]): file id to data: address, loaded by the caller. */
  loadFiles?: () => Promise<Record<string, Record<string, unknown>>>;
  /** A real change: the scene to save. */
  onChange: (scene: DrawingScene) => void;
  /** An element's link was clicked ([[note]] or an address). */
  onLink: (link: string, newWindow: boolean) => void;
  /** Drawn inside a note: no full menu, the wheel scrolls the note. */
  embedded?: boolean;
}

export interface DrawingHandle {
  /** The file changed on disk (another person, an agent): show it, unless it is what we saved. */
  update(scene: DrawingScene): void;
  setEditable(editable: boolean): void;
  setTheme(theme: 'light' | 'dark'): void;
  destroy(): void;
}

type Api = {
  updateScene: (scene: Record<string, unknown>) => void;
  addFiles: (files: Record<string, unknown>[]) => void;
  getSceneElementsIncludingDeleted: () => readonly Record<string, unknown>[];
  getFiles: () => Record<string, unknown>;
  scrollToContent: (target?: unknown, opts?: Record<string, unknown>) => void;
};

/** Hand-written (skeleton) elements made whole; whole ones kept as they are, in order. */
export function completeElements(elements: Record<string, unknown>[]): Record<string, unknown>[] {
  if (!needsCompleting(elements)) return elements;
  const out: Record<string, unknown>[] = [];
  let run: Record<string, unknown>[] = [];
  const flush = () => {
    if (!run.length) return;
    out.push(...(convertToExcalidrawElements(run as never, { regenerateIds: false }) as unknown as Record<string, unknown>[]));
    run = [];
  };
  for (const element of elements) {
    if (needsCompleting([element])) run.push(element);
    else { flush(); out.push(element); }
  }
  flush();
  return out;
}

const KEPT_APP_STATE = ['viewBackgroundColor', 'gridSize', 'gridStep', 'gridModeEnabled', 'currentItemFontFamily', 'currentItemStrokeColor', 'currentItemBackgroundColor', 'currentItemRoughness', 'currentItemStrokeWidth', 'currentItemFontSize', 'currentItemTextAlign', 'currentItemRoundness'];

export function mountDrawing(target: HTMLElement, options: DrawingOptions): DrawingHandle {
  const root: Root = createRoot(target);
  let api: Api | null = null;
  let editable = options.editable;
  let theme = options.theme;
  let base = options.scene;
  let elements = restoreElements(completeElements(base.elements) as never, null, { refreshDimensions: false, repairBindings: true }) as unknown as Record<string, unknown>[];
  let files: Record<string, Record<string, unknown>> = { ...base.files };
  let saved = sceneSignature(elements, files, base.appState.viewBackgroundColor);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: DrawingScene | null = null;
  /** A newer file text that came before the editor was ready: shown as soon as it is. */
  let waiting: DrawingScene | null = null;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (pending) { const next = pending; pending = null; options.onChange(next); }
  };

  const changed = (els: readonly Record<string, unknown>[], appState: Record<string, unknown>, fileMap: Record<string, unknown>) => {
    if (!editable) return;
    const signature = sceneSignature(els, fileMap, appState.viewBackgroundColor);
    if (signature === saved) return;
    saved = signature;
    const kept: Record<string, unknown> = { ...base.appState };
    for (const key of KEPT_APP_STATE) if (key in appState) kept[key] = appState[key];
    // Deleted elements are dropped from the file (Excalidraw keeps them for undo while open).
    pending = { elements: els.filter(e => !e.isDeleted).map(e => ({ ...e })), appState: kept, files: { ...(fileMap as DrawingScene['files']) }, extra: base.extra };
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 700);
  };

  const render = () => {
    root.render(createElement(Excalidraw as never, {
      initialData: {
        elements,
        appState: { ...base.appState, viewBackgroundColor: base.appState.viewBackgroundColor ?? '#ffffff' },
        files,
        scrollToContent: true,
      },
      excalidrawAPI: (value: Api) => {
        api = value;
        if (waiting) { const next = waiting; waiting = null; handle.update(next); }
        if (options.loadFiles) void options.loadFiles().then(loaded => {
          const list = Object.values(loaded);
          if (!list.length || !api) return;
          Object.assign(files, loaded);
          api.addFiles(list);
          saved = sceneSignature(api.getSceneElementsIncludingDeleted(), api.getFiles(), base.appState.viewBackgroundColor);
        }).catch(error => console.warn(error));
      },
      onChange: changed,
      viewModeEnabled: !editable,
      theme,
      autoFocus: false,
      detectScroll: true,
      handleKeyboardGlobally: false,
      aiEnabled: false,
      // Other sites' pages in a drawing: the page's Content-Security-Policy refuses them anyway.
      validateEmbeddable: () => false,
      UIOptions: {
        canvasActions: { loadScene: false, saveToActiveFile: false, saveAsImage: true, export: { saveFileToDisk: true }, toggleTheme: null, changeViewBackgroundColor: editable },
        tools: { image: editable },
      },
      onLinkOpen: (element: { link?: string | null }, event: { preventDefault: () => void; detail?: { nativeEvent?: MouseEvent } }) => {
        const link = element.link;
        if (!link) return;
        event.preventDefault();
        const native = event.detail?.nativeEvent;
        options.onLink(link, !!(native && (native.ctrlKey || native.metaKey)));
      },
    },
    // A short menu: the file is saved by itself, so no Open or Save.
    createElement(MainMenu as never, null,
      createElement((MainMenu as unknown as { DefaultItems: Record<string, unknown> }).DefaultItems.SaveAsImage as never),
      createElement((MainMenu as unknown as { DefaultItems: Record<string, unknown> }).DefaultItems.Export as never),
      createElement((MainMenu as unknown as { DefaultItems: Record<string, unknown> }).DefaultItems.ClearCanvas as never),
      createElement((MainMenu as unknown as { DefaultItems: Record<string, unknown> }).DefaultItems.ChangeCanvasBackground as never),
      createElement((MainMenu as unknown as { DefaultItems: Record<string, unknown> }).DefaultItems.Help as never),
    )));
  };
  const handle: DrawingHandle = {
    update(scene) {
      if (!api) { waiting = scene; return; }
      const next = restoreElements(completeElements(scene.elements) as never, null, { refreshDimensions: false, repairBindings: true }) as unknown as Record<string, unknown>[];
      const signature = sceneSignature(next, scene.files, scene.appState.viewBackgroundColor);
      base = scene;
      if (signature === saved) return;
      // What is waiting to be saved loses to the file: the newer text wins (as in the canvas board).
      if (timer) clearTimeout(timer);
      timer = null; pending = null;
      saved = signature;
      elements = next;
      files = { ...files, ...scene.files };
      const newFiles = Object.values(scene.files);
      if (newFiles.length) api.addFiles(newFiles);
      api.updateScene({ elements: next, appState: { viewBackgroundColor: scene.appState.viewBackgroundColor ?? '#ffffff' }, captureUpdate: CaptureUpdateAction.NEVER });
    },
    setEditable(value) {
      if (value === editable) return;
      flush();
      editable = value;
      if (api) { elements = api.getSceneElementsIncludingDeleted().filter(e => !e.isDeleted) as Record<string, unknown>[]; }
      render();
    },
    setTheme(value) {
      if (value === theme) return;
      theme = value;
      render();
    },
    destroy() {
      flush();
      root.unmount();
    },
  };
  render();
  return handle;
}
