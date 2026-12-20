// On metatrash.com the page Metatrash writes names the space and file to open in
// <meta name="metatrash-app" content="{...}">, since the site's CSP allows no inline script.
// They become the same window values the desktop app's Rust side sets.

export interface SiteConfig {
  /** The space's folder, as its website path: /spaces/owner/slug or /spaces/public. */
  root: string;
  /** The file to open (a full path under root), or null for the space's first note. */
  file: string | null;
  /** The page's address when it isn't the file's own one (the home page, /). */
  address?: string;
  /** The address of the space's top folder when it isn't root: /docs for the docs space. */
  addressRoot?: string;
}

/** The page's own <title>, as Metatrash wrote it, before the app names the open document. */
const pageTitle = typeof document === 'undefined' ? '' : document.title;

/**
 * The tab title to keep instead of the open document's (0.43.0): the page's own title while no
 * document has opened yet, so the tab never reads "Untitled" on the site, and on the home page's
 * own file (collumii.com/), whose title is the site's. null otherwise.
 */
export function siteTitle(path: string | null): string | null {
  const config = readSiteConfig();
  if (!config || !pageTitle) return null;
  if (path === null) return pageTitle;
  return config.address && path === config.file ? pageTitle : null;
}

export function readSiteConfig(): SiteConfig | null {
  const content = document.querySelector<HTMLMetaElement>('meta[name="metatrash-app"]')?.content;
  if (!content) return null;
  try { return JSON.parse(content) as SiteConfig; } catch { return null; }
}

/** Opens the page's space and file as if they came from Explorer: the file for reading. */
export function applySiteConfig() {
  const config = readSiteConfig();
  if (!config) return;
  window.__SLATE_VIEWER_INITIAL_FOLDER__ = config.root;
  window.__SLATE_VIEWER_INITIAL_FILE__ = config.file;
  window.__SLATE_VIEWER_LAUNCHED__ = true;
  window.__SLATE_VIEWER_RESUME__ = false;
}

/**
 * Keeps the address bar on the open file (/spaces/owner/slug/file, or /docs/file in the docs
 * space), so a reload or a copied address opens it again. The page's own file keeps the address
 * the page was opened at when that isn't the file's own (metatrash.com/ for the home page).
 */
export function showAddress(path: string | null) {
  const address = addressOf(path);
  if (!address) return;
  if (address !== location.pathname) history.replaceState(history.state, '', address);
  rememberPlace(address);
}

/**
 * The address the page shows for a file (see showAddress), or null when it isn't a file of the
 * page's space. The page's own file keeps the address the page was opened at (/ for the home page).
 */
export function addressOf(path: string | null): string | null {
  const config = readSiteConfig();
  if (!config || !path || !path.startsWith(config.root + '/')) return null;
  const base = config.addressRoot ?? config.root;
  // Not location.pathname for the page's own file: after moving to other files it is theirs.
  return path === config.file && config.address ? config.address : base + encodePath(path.slice(config.root.length));
}

/**
 * The file the address bar names now (a full path under the page's root), or null: for the
 * browser's Back and Forward (0.75.0) to entries that don't say which file they are.
 */
export function pathAtAddress(): string | null {
  const config = readSiteConfig();
  if (!config) return null;
  if (config.address && location.pathname === config.address) return config.file;
  const link = siteLink(location.pathname);
  return link && 'path' in link && !link.path.endsWith('/') ? link.path : null;
}

// ---- Coming back to where you were --------------------------------------------------------------

const LAST_PLACE = 'metatrash.lastPlace';
const GOING_HOME = 'metatrash.goingHome';

/** An address worth coming back to: a file or folder of a space, or the home page (/). */
const placeAddress = (address: string) => address === '/' || /^\/(spaces|docs)\/[^/]/.test(address);

/**
 * Whether the page is signed in (0.47.2): only then is the place remembered. Signing out lands on
 * the docs space's home, and that page, recorded signed out, took the place of where the person
 * was, so signing in again opened it. null until the page knows; addresses shown meanwhile wait.
 */
let remembering: boolean | null = null;
/**
 * The home page opened as an arrival (not a reload, Back or the home link) with no browser-wide
 * place to go back to, as after signing in again: the account's own place may still say (0.107.0).
 */
let homeLanding = false;
let waitingPlace: string | null = null;
/**
 * The signed-in account (0.95.0): each account of the browser also keeps its own last place, so
 * switching accounts opens the page that account was on, as signing in does.
 */
let placeAccount = '';
const accountPlace = (account: string) => `${LAST_PLACE}:${account}`;

/** Notes the address of the open file, so metatrash.com opens it again next time. */
function rememberPlace(address: string) {
  if (!placeAddress(address)) return;
  if (remembering === null) { waitingPlace = address; return; }
  if (!remembering) return;
  try {
    localStorage.setItem(LAST_PLACE, address);
    if (placeAccount) localStorage.setItem(accountPlace(placeAccount), address);
  } catch { /* private window: nothing remembered */ }
}

/** The page found out whether it is signed in, and as whom: remember places from now on only if it is. */
export function rememberPlacesWhile(signedIn: boolean, account = ''): boolean {
  remembering = signedIn;
  placeAccount = signedIn ? account : '';
  const landed = homeLanding;
  homeLanding = false;
  // Signed in again on the home page (0.107.0): signing out forgot the browser's place but not
  // this account's, so open that, before the home page is remembered in its stead.
  if (signedIn && account && landed) {
    try {
      const last = localStorage.getItem(accountPlace(account));
      if (last && last !== '/' && placeAddress(last)) {
        waitingPlace = null;
        localStorage.setItem(LAST_PLACE, last);
        location.replace(last);
        return true;
      }
    } catch { /* nothing remembered */ }
  }
  const waiting = waitingPlace;
  waitingPlace = null;
  if (waiting) rememberPlace(waiting);
  return false;
}

/**
 * Forgets the browser-wide last place (signing out: the next person on this browser starts at the
 * home page). Each account's own place stays (0.107.0, Dave): it is used only once that account
 * signs in again, and then the site opens where they left off, as it did before they signed out.
 */
export function forgetPlace() {
  try { localStorage.removeItem(LAST_PLACE); } catch { /* nothing remembered */ }
}

/**
 * Switched to another account (0.95.0): where to go now, the page that account had open last
 * (signing in opens it the same way), or the home page. The browser-wide last place becomes that
 * account's, so the home page doesn't send it to the page of the account it left.
 */
export function placeAfterSwitch(account: string): string {
  try {
    const last = localStorage.getItem(accountPlace(account));
    if (last && placeAddress(last) && last !== '/') {
      localStorage.setItem(LAST_PLACE, last);
      return last;
    }
    localStorage.removeItem(LAST_PLACE);
  } catch { /* nothing remembered */ }
  return '/';
}

/** The home page link was clicked: show the home page this once instead of the last place. */
export function goingHome() {
  try { sessionStorage.setItem(GOING_HOME, '1'); } catch { /* the home page then opens the last place */ }
}

/**
 * On the home page (metatrash.com/), goes back to the file the person had open last time, so the
 * site opens where they left off. Not when they asked for the home page (its link, a reload, Back),
 * or the address says more (#settings). Returns true while the browser moves on.
 */
export function restoreLastPlace(): boolean {
  const config = readSiteConfig();
  if (!config || config.address !== '/' || location.pathname !== '/' || location.hash || location.search) return false;
  let last: string | null = null;
  try {
    if (sessionStorage.getItem(GOING_HOME)) { sessionStorage.removeItem(GOING_HOME); return false; }
    last = localStorage.getItem(LAST_PLACE);
  } catch {
    return false;
  }
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navigation?.type === 'reload' || navigation?.type === 'back_forward') return false;
  if (!last || last === '/' || !placeAddress(last)) { homeLanding = true; return false; }
  // Forgotten on the way (0.80.0): the page that opens remembers itself again when it is there,
  // but a page that has gone (a 404) doesn't, so Home then shows the home page instead of sending
  // the person back to the missing page every time.
  forgetPlace();
  location.replace(last);
  return true;
}

/** A path's segments escaped for an address (/notes/a b.md -> /notes/a%20b.md). */
const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/**
 * A file's address on the site (/spaces/owner/slug/file, or /docs/file in the docs space), for
 * Copy Address. path is the file's full site path under the page's root.
 */
export function siteAddress(path: string): string {
  const config = readSiteConfig();
  if (!config || !path.startsWith(config.root + '/')) return path;
  return (config.addressRoot ?? config.root) + encodePath(path.slice(config.root.length));
}

/**
 * Where a link in a document on the site goes (0.87.0 site addresses): a path in this page's space
 * (/docs/x.md in the docs space, /spaces/owner/slug/x.md, or the same with this site's origin)
 * opens here; any other address on this site is a page load; null for everything else (not on the
 * site, or a relative link), which the caller handles as before.
 */
export function siteLink(url: string): { path: string } | { navigate: string } | null {
  const config = readSiteConfig();
  if (!config) return null;
  let address: URL;
  if (url.startsWith('/') && !url.startsWith('//')) address = new URL(url, location.origin);
  else {
    try { address = new URL(url); } catch { return null; }
    if (address.origin !== location.origin) return null;
  }
  let pathname = address.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { /* keep it as written */ }
  for (const base of [config.addressRoot, config.root]) {
    if (base && pathname.startsWith(base + '/') && pathname.length > base.length + 1) {
      return { path: config.root + pathname.slice(base.length) };
    }
  }
  return { navigate: address.href };
}
