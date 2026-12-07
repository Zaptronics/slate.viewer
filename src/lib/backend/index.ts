// The backend this build talks to: '$backend' is desktop.ts (Tauri) for Slate Viewer and web.ts
// (the site API) for `vite build --mode web`, the build Metatrash serves on metatrash.com.
// See vite.config.ts.

import { backend as chosen } from '$backend';
import type { Backend } from './types';
import { installDemoOverlay } from '../demo/overlay';

// A guided tour's staged changes are read through this backend (Viewer 0.72.0); outside a tour
// every call goes straight through.
installDemoOverlay(chosen);
export const backend: Backend = chosen;
export const capabilities = backend.capabilities;
export type * from './types';
