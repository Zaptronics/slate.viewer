// metatrash.com: what the Settings dialog reads and changes, through the site
// API's account routes (/api/v1/site/account, Metatrash 0.79.0; Services 0.80.0; Security 0.81.0). Writes carry
// the session's CSRF token; the steps that need a recent sign-in answer 403
// step_up_needed, and the dialog asks the person to confirm it's them.

import { pickerSession } from './siteSpaces';

const API = '/api/v1/site/account';

/** owner (Metatrash 0.95.23) is set on a space of an account this person manages, such as an organisation they are an
 * admin of; it is absent on their own spaces. */
/** limit: the owner's storage limit for the space in bytes, absent for none (Metatrash 0.99.3). */
export interface AccountSpace { id: string; name: string; slug: string; space?: string; ready: boolean; web?: boolean; timezone?: string; usage?: Usage; owner?: string; limit?: number;
  /** The person's Private space (Metatrash 0.108.0): only ever theirs, not counted, can't be shared, moved or deleted. */
  privateSpace?: boolean }
/** Storage in bytes (Metatrash 0.89.0): git is the space's text with every version, files its virtual files (every version
 * kept), bytes both. measured is when the oldest number was measured. */
export interface Usage { bytes: number; git: number; files: number; measured?: string;
  /** The space's databases (Metatrash 0.112.0); a space the server hasn't opened since it started counts them in git. */
  databases?: number }
/** The account's storage: the sum over its spaces. deleted is what its deleted spaces take up until they are removed for
 * good (not in bytes); allowance is 0 or absent while no limit applies. */
export interface Storage extends Usage { deleted?: number; allowance?: number }
export interface JoinedSpace { space: string; name: string; owner: string; status: string; open?: boolean }
/** agentPermission (Metatrash 0.101.0): on an owned space's invitation, what their connected apps may do once they
 * accept; absent when the server keeps no choice. */
export interface Invitation { id: string; spaceId?: string; name?: string; owner?: string; email?: string; status?: string; expires: string; agentPermission?: string }
export interface Offer { spaceId: string; name: string; slug: string; from: string; expires: string }

export interface Account {
  /** Edition-specific response fields are interpreted by compiled-in additions. */
  [key: string]: unknown;
  email: string;
  username?: string;
  maxSpaces: number;
  canCreate: boolean;
  /**
   * Why the account can't create a space of its own just now (Metatrash 0.98.1): the billing
   * gate's refusal, such as "Creating a space needs a membership." canCreate is then false.
   */
  createNeeds?: string;
  defaultTimezone: string;
  /** Owners may limit each space's storage (Metatrash 0.99.3, when the server has the column). */
  spaceLimits?: boolean;
  /** Connected AI apps are on (sharing shows what members' apps may do). */
  apps?: boolean;
  fresh?: boolean;
  spaces: AccountSpace[];
  joined: JoinedSpace[];
  invitations: Invitation[];
  offers: Offer[];
  /** The usernames of the accounts this person manages (Metatrash 0.95.23): organisations they are an admin of. */
  manages?: string[];
  storage?: Storage;
  unavailable?: string[];
}

export interface Member { id: string; email: string; username?: string; status: string; agentPermission: string }

export interface Sharing {
  id: string; name: string; slug: string; space: string;
  invitations: Invitation[];
  members: Member[];
  transfer?: { toEmail: string; toUsername?: string; expires: string; expired?: boolean };
  candidates: Member[];
  /** Where this person can move the space (Metatrash 0.95.23): their own username and the accounts they manage. */
  moveTo?: string[];
  fresh?: boolean;
  apps?: boolean;
}

export interface ConfirmWays {
  fresh?: boolean;
  minutes?: number;
  email?: boolean;
  address: string;
  totp?: boolean;
  /** WebAuthn request options (JSON) when the account has passkeys. */
  passkey?: string;
  sent?: boolean;
}

export interface Notice {
  /** Edition-specific response fields are interpreted by compiled-in additions. */
  [key: string]: unknown;
  notice?: string;
  space?: string;
  signedOut?: boolean;
  /** The notice says something did not work (an agent's test). */
  failed?: boolean;
  /** Where to go next (GitHub, to connect it). */
  redirect?: string;
}

// Services (Metatrash 0.80.0).
/** What a connected app may do in one space (Metatrash 0.122.0). The first seven are ordinary; spaceSettings
 * (locks, sharing, what visitors see, time zone) and appPermissions (changing other apps' permissions) are privileged. */
export type AppPermission =
  'readFiles' | 'writeFiles' | 'deleteFiles' | 'readTables' | 'changeRows' | 'manageTables' | 'folderSettings' |
  'spaceSettings' | 'appPermissions';
export const APP_PERMISSIONS: { value: AppPermission; label: string; hint: string; privileged?: boolean }[] = [
  { value: 'readFiles', label: 'Read files', hint: 'Read, list, search, History, download' },
  { value: 'writeFiles', label: 'Write files', hint: 'Create and change files, upload, convert, GitHub pull and push' },
  { value: 'deleteFiles', label: 'Delete and move files', hint: 'Delete files and folders, move and rename' },
  { value: 'readTables', label: 'Read tables', hint: 'Read databases and data sources' },
  { value: 'changeRows', label: 'Change rows', hint: 'Add, change and delete rows in tables' },
  { value: 'manageTables', label: 'Manage tables', hint: 'Create, change and drop tables, add and remove databases' },
  { value: 'folderSettings', label: 'Folder settings', hint: 'Change folder settings and folder actions (not locks)' },
  { value: 'spaceSettings', label: 'Space settings', hint: 'Change locks, what web visitors see, and for your own spaces sharing on the web and the time zone', privileged: true },
  { value: 'appPermissions', label: 'App permissions', hint: 'Change what your other apps may do here (never its own, never these two)', privileged: true },
];
export interface AppSpace { id: string; name: string; access: string; permissions?: AppPermission[]; allowed?: AppPermission[] }
export interface App { id: string; name: string; host: string; kind: string; created: string; lastUsed?: string; spaces: AppSpace[] }
export interface Agent {
  id: string; name: string; provider: string; providerName: string; model: string; keyHint: string;
  endpoint?: string; default?: boolean; dailyCap: number; usedToday: number; created: string;
}
export interface AgentProvider { value: string; name: string; model: string; keysURL: string }
export interface OptIn { id: string; action: string; space: string; spaceName: string; folder: string; agentName: string; created: string }
export interface GitHubInstallation { id: string; accountLogin: string; accountType: string; githubLogin: string; status: string; connected: string; settingsURL: string }
export interface Services {
  apps?: { connectURL: string; list: App[] };
  agents?: { list: Agent[]; providers: AgentProvider[]; optIns: OptIn[]; max: number };
  github?: { list: GitHubInstallation[] };
  fresh?: boolean;
  unavailable?: string[];
  /** The server can change apps' permissions (Metatrash 0.122.0 with its database step). */
  appPermissions?: boolean;
}
export interface AppSpaces {
  id: string; name: string; host: string; kind: string; created: string; canWrite?: boolean;
  spaces: { id: string; name: string; space: string; owned?: boolean; choice: string; writeAllowed?: boolean }[];
  kept?: number;
}
export interface ActionOffer {
  job: string; space: string; folder: string; action: string; file: string; status: string; reason?: string;
  model?: string; modelName: string; keysURL?: string; do?: string; doFile?: string; steps: number;
  /** contributor: opt in to pay for it; member: the person's own action; owner: the owner pays. */
  pays: 'contributor' | 'member' | 'owner';
  agents: { id: string; name: string; keyHint: string }[];
  current?: string;
}

// Security (Metatrash 0.81.0).
export interface Passkey { id: string; name: string; created: string; lastUsed: string; synced?: boolean }
export interface Device { id: string; device: string; ip?: string; signedIn: string; lastUsed: string; current?: boolean }
export interface Security {
  /** Edition-specific response fields are interpreted by compiled-in additions. */
  [key: string]: unknown;
  email: string;
  fresh?: boolean;
  minutes?: number;
  /** A change finished on another page. */
  notice?: string;
  passkeys: Passkey[];
  maxPasskeys?: boolean;
  /** WebAuthn creation options (JSON), while fresh. */
  createOptions?: string;
  /** Absent when the server has no authenticator app sign-in. */
  totp?: { enabled?: boolean; added?: string; lastUsed?: string; pending?: boolean; replacing?: boolean; qr?: string; secret?: string };
  emailLogin?: boolean;
  canTurnOffEmail?: boolean;
  strong?: boolean;
  recovery: number;
  recoveryCreated?: string;
  /** Shown once, right after they are created. */
  newRecoveryCodes?: string[];
  emailChangeTo?: string;
  sessions: Device[];
  otherSessions: number;
}

export class AccountError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly fields: { name: string; message: string }[] = []) { super(message); }
}

let csrf: Promise<string> | null = null;
function token(): Promise<string> {
  csrf ??= pickerSession().then(s => s.csrf ?? '').catch(error => { csrf = null; throw error; });
  return csrf;
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = {};
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    headers['X-Metatrash-CSRF'] = await token();
  }
  const res = await fetch(API + path, { method, headers, credentials: 'same-origin', body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const error = (data as { error?: { message?: string; code?: string; fields?: { name: string; message: string }[] } } | null)?.error;
    throw new AccountError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '', error?.fields ?? []);
  }
  return data as T;
}

/** A POST to one of the account routes an extension adds, such as Collumii's workflows/<action> (Viewer 0.54.0). */
export function accountPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  // Paths here are written as "workflows/tasks"; the account routes start with a slash (0.56.1:
  // without it every workflow call went to /api/v1/site/accountworkflows/... and answered 404).
  return call<T>('POST', path.startsWith('/') ? path : `/${path}`, body);
}

/** Running a folder action again on every file it covers (Metatrash 0.101.0): confirm false asks how many and who
 * pays; confirm true queues the jobs. payer is "you" or the name of whoever pays. */
export interface Rerun { files: number; sample: string[]; payer: string; model: string; queued?: number }

export async function rerunAction(space: string, folder: string, action: string, confirm: boolean): Promise<Rerun> {
  const res = await fetch(`/api/v1/site/spaces/${space.split('/').map(encodeURIComponent).join('/')}/rerun`, {
    method: 'POST', credentials: 'same-origin', body: JSON.stringify({ folder, action, confirm }),
    headers: { 'Content-Type': 'application/json', 'X-Metatrash-CSRF': await token() },
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const error = (data as { error?: { message?: string; code?: string } } | null)?.error;
    throw new AccountError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '');
  }
  return data as Rerun;
}

/** Failed folder action runs tried again or dismissed (Metatrash 0.153.0); left says why any weren't. */
export interface FailedRunsResult { retried: number; dismissed: number; left?: string[] }

export async function actOnFailedRuns(space: string, jobs: string[], what: 'retry' | 'dismiss'): Promise<FailedRunsResult> {
  return spacePost<FailedRunsResult>(space, 'failed-runs', { jobs, do: what });
}

/** A space's databases (Metatrash 0.112.0): main is always there; its owner adds more. A table a person made is
 * locked against agents changing its columns or dropping it until a person releases it. */
export interface DatabaseTable { name: string; database: string; createdBy?: string; locked: boolean }
export interface SpaceDatabase { name: string; bytes: number; tables: DatabaseTable[] }
/** maxBytes, off, agentNoSchema and agentReadOnly (Metatrash 0.114.0) come from the owner's organisation rules. */
export interface SpaceDatabases {
  space: string; databases: SpaceDatabase[]; max: number
  maxBytes?: number; off?: boolean; agentNoSchema?: boolean; agentReadOnly?: boolean
}

async function spacePost<T>(space: string, resource: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/v1/site/spaces/${space.split('/').map(encodeURIComponent).join('/')}/${resource}`, {
    method: 'POST', credentials: 'same-origin', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'X-Metatrash-CSRF': await token() },
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const error = (data as { error?: { message?: string; code?: string } } | null)?.error;
    throw new AccountError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '');
  }
  return data as T;
}

export const databases = {
  list: async (space: string): Promise<SpaceDatabases> => {
    const res = await fetch(`/api/v1/site/spaces/${space.split('/').map(encodeURIComponent).join('/')}/databases`, { credentials: 'same-origin' });
    let data: unknown = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      const error = (data as { error?: { message?: string; code?: string } } | null)?.error;
      throw new AccountError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '');
    }
    return data as SpaceDatabases;
  },
  add: (space: string, name: string) => spacePost<SpaceDatabases>(space, 'databases', { name }),
  remove: (space: string, name: string) => spacePost<SpaceDatabases>(space, 'databases', { name, remove: true }),
  lock: (space: string, database: string, table: string, locked: boolean) =>
    spacePost<{ table: DatabaseTable }>(space, 'table-lock', { database, table, locked }),
};

/** What a space takes up (Metatrash 0.134.0): its files as they are now, their older versions and deleted files
 * (history), and its databases, in bytes. */
export interface UsageSplit { current: number; history: number; databases: number; total: number; measured?: string }
/** The owner's wipe of a space's history (Metatrash 0.134.0): it runs on the server, this says how it went. */
export interface WipeStatus { running: boolean; before?: string; started?: string; finished?: string; commitsBefore?: number; commitsAfter?: number; error?: string }

async function spaceGet<T>(space: string, resource: string): Promise<T> {
  const res = await fetch(`/api/v1/site/spaces/${space.split('/').map(encodeURIComponent).join('/')}/${resource}`, { credentials: 'same-origin' });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const error = (data as { error?: { message?: string; code?: string } } | null)?.error;
    throw new AccountError(res.status === 404 || res.status === 405 ? 'This needs Metatrash 0.134.0 or later on this server.' : error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '');
  }
  return data as T;
}

export const spaceHistory = {
  usage: (space: string) => spaceGet<UsageSplit>(space, 'usage'),
  wipeStatus: (space: string) => spaceGet<WipeStatus>(space, 'wipe-history'),
  /** before: YYYY-MM-DD, or '' for all of it up to now. */
  wipe: (space: string, before: string) => spacePost<WipeStatus>(space, 'wipe-history', { before, confirm: true }),
};

/** What sharing a space on the web shows (Metatrash 0.121.0, its owner only): its files, uploaded files and saved
 * versions, and each table with what visitors may do with it. hidden (the default) means visitors can't see it exists;
 * read lets them read it; write also lets signed-in visitors add and change its rows where the space lets visitors
 * change files (the public space). history: visitors may open History and older versions. */
export type TableLevel = 'hidden' | 'read' | 'write';
export interface PublishingTable { database: string; name: string; rows: number; public: TableLevel }
export interface Publishing {
  space: string; state: string; files: number; virtualFiles: number; commits: number; since?: string
  history: boolean; databases: string[]; tables: PublishingTable[]
}

export const publishing = {
  get: async (space: string): Promise<Publishing> => {
    const res = await fetch(`/api/v1/site/spaces/${space.split('/').map(encodeURIComponent).join('/')}/publishing`, { credentials: 'same-origin' });
    let data: unknown = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      const error = (data as { error?: { message?: string; code?: string } } | null)?.error;
      throw new AccountError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '');
    }
    return data as Publishing;
  },
  /** tables: "table" for main's, "database.table" for the others. */
  set: (space: string, ifInState: string, history: boolean, tables: Record<string, TableLevel>) =>
    spacePost<Publishing>(space, 'publishing', { ifInState, history, tables }),
};

export const account = {
  get: () => call<Account>('GET', ''),
  sharing: (id: string) => call<Sharing>('GET', `/spaces/${encodeURIComponent(id)}/sharing`),
  confirmWays: () => call<ConfirmWays>('GET', '/confirm'),
  post: (path: string, body: Record<string, unknown> = {}) => call<Notice>('POST', path, body),
  /** The username, or the one the server suggests for a new account (Metatrash 0.149.0). */
  usernameState: () => call<{ username?: string; suggestion?: string }>('GET', '/username'),
  /** Whether a username may be chosen now, and why not (Metatrash 0.149.0). */
  checkUsername: (username: string) => call<{ available: boolean; message?: string }>('POST', '/username/check', { username }),
  space: (id: string, action: string, body: Record<string, unknown> = {}) => call<Notice>('POST', `/spaces/${encodeURIComponent(id)}/${action}`, body),
  services: () => call<Services>('GET', '/services'),
  appSpaces: (id: string) => call<AppSpaces>('GET', `/services/apps/${encodeURIComponent(id)}`),
  actionOffer: (job: string) => call<ActionOffer>('GET', `/services/actions/${encodeURIComponent(job)}`),
  service: (path: string, body: Record<string, unknown> = {}) => call<Notice>('POST', `/services/${path}`, body),
  security: () => call<Security>('GET', '/security'),
  secure: (path: string, body: Record<string, unknown> = {}) => call<Notice>('POST', `/security/${path}`, body),
};

/** The app's address for a space (owner/slug), and its download. */
export const openAddress = (space: string) => `/spaces/${space.split('/').map(encodeURIComponent).join('/')}/`;
export const downloadAddress = (space: string) => `/spaces/${space.split('/').map(encodeURIComponent).join('/')}/?export`;

// Passkeys: base64url <-> bytes, as passkey.js on the account pages does.
function decode(text: string): ArrayBuffer {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}
function encode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const passkeysSupported = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;

/** Asks the browser for a passkey with the server's options; returns the fields /confirm/passkey takes. */
export async function passkeyAssertion(optionsJSON: string): Promise<Record<string, string>> {
  const options = JSON.parse(optionsJSON);
  options.challenge = decode(options.challenge);
  if (options.allowCredentials) options.allowCredentials = options.allowCredentials.map((c: { id: string }) => ({ ...c, id: decode(c.id) }));
  const credential = (await navigator.credentials.get({ publicKey: options })) as PublicKeyCredential | null;
  if (!credential) throw new Error('No passkey was chosen.');
  const r = credential.response as AuthenticatorAssertionResponse;
  return {
    credential: encode(credential.rawId),
    client_data: encode(r.clientDataJSON),
    authenticator_data: encode(r.authenticatorData),
    signature: encode(r.signature),
    user_handle: r.userHandle ? encode(r.userHandle) : '',
  };
}

/** Asks the browser to make a passkey with the server's options; returns the fields passkeys/add takes. */
export async function passkeyCreation(optionsJSON: string): Promise<Record<string, string>> {
  const options = JSON.parse(optionsJSON);
  options.challenge = decode(options.challenge);
  options.user.id = decode(options.user.id);
  options.excludeCredentials = (options.excludeCredentials ?? []).map((c: { id: string }) => ({ ...c, id: decode(c.id) }));
  const credential = (await navigator.credentials.create({ publicKey: options })) as PublicKeyCredential | null;
  if (!credential) throw new Error('No passkey was made.');
  const r = credential.response as AuthenticatorAttestationResponse;
  return {
    client_data: encode(r.clientDataJSON),
    attestation: encode(r.attestationObject),
    transports: typeof r.getTransports === 'function' ? r.getTransports().join(',') : '',
  };
}

/**
 * What went wrong with a passkey, in words. `using` is true when a passkey was asked for (signing in
 * or confirming it's you): browsers answer NotAllowedError alike when the person cancels, when it
 * times out and when this device has no passkey for the site, so the message covers all three
 * (0.47.2; before, it said only "Cancelled or timed out").
 */
export function passkeyProblem(error: unknown, using = false): string {
  switch ((error as { name?: string } | null)?.name) {
    case 'NotAllowedError': return using
      ? 'No passkey was used. This browser found none of your passkeys for this site: they may be on another device or in another password manager, or made for the site’s old address, which passkeys don’t follow. Try again, or use another way, then add a passkey on this device in Settings → Security.'
      : 'Cancelled or timed out. Try again when you’re ready.';
    case 'SecurityError': return 'Passkeys are not available on this address.';
    case 'InvalidStateError': return 'This device or password manager already has a passkey for your account.';
    default: return `Your browser could not use a passkey${error instanceof Error && error.message ? `: ${error.message}` : '.'}`;
  }
}

/** The browser's time zones, for the time zone field's suggestions. */
export function timeZones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  } catch {
    return [];
  }
}

export function browserZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { return ''; }
}

/** A byte count for people, in binary units as the server counts them (1 GB = 1024 MB). */
export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return n === 1 ? '1 byte' : `${n} bytes`;
}



/** An RFC 3339 time as a date for people ("2 Dec 2026"), in UTC. */
export function formatDay(when: string | undefined): string {
  const t = when ? new Date(when) : null;
  if (!t || Number.isNaN(t.getTime())) return '';
  return t.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** How long ago an RFC 3339 time was, roughly ("" for none). */
export function measuredAgo(when: string | undefined, now = Date.now()): string {
  const t = when ? Date.parse(when) : NaN;
  if (Number.isNaN(t)) return '';
  const minutes = Math.max(0, Math.round((now - t) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}
