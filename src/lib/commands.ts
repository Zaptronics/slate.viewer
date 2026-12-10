/**
 * Commands (0.87.0, Obsidian release C): one list feeding the command palette (Ctrl+Shift+P) and
 * the person's own hotkeys. Every menu item is a command (named by its menu and text, so the
 * palette always matches the menus), plus commands that live only in the palette (Today's note,
 * Insert Template, Fold All, background commands such as Convert to Markdown). Hotkeys a person
 * sets are kept per machine (localStorage) by command id, and work beside the built-in keys.
 * No imports beyond menu.ts and fuzzy.ts, so tests/commands.test.mjs can bundle it.
 */
import { isSeparator, menuText, type MenuEntry } from './menu';
import { fuzzyFilter } from './fuzzy';

export interface Command {
  /** Stable id, such as "file/save" or "today": hotkeys are kept by it. */
  id: string;
  /** What the palette shows, such as "Save". */
  title: string;
  /** Where it is from, such as "File" or "Note": shown dimmed, and searched too. */
  group: string;
  /** The built-in shortcut, as the menus write it ("Ctrl+Shift+S"). */
  keys?: string;
  enabled: boolean;
  run: () => unknown;
}

const slug = (text: string) => menuText(text).replace(/…/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');

/**
 * The menus as commands: every item with an action, submenus as "Menu › Sub". Items with a check
 * mark say "on" or "off" in the palette. Recent-file entries (icons) are left out.
 */
export function menuCommands(menus: MenuEntry[]): Command[] {
  const out: Command[] = [];
  const walk = (entries: MenuEntry[], path: string[]) => {
    for (const entry of entries) {
      if (isSeparator(entry) || entry.icon) continue;
      const title = menuText(entry.text).replace(/…$/, '');
      if (entry.items) {
        walk(entry.items, [...path, title]);
        continue;
      }
      if (!entry.action) continue;
      const id = [...path, title].map(slug).join('/');
      out.push({
        id,
        title: entry.checked === undefined ? title : `${title} (${entry.checked ? 'on' : 'off'})`,
        group: path.join(' › '),
        keys: entry.keys,
        enabled: entry.enabled !== false,
        run: entry.action,
      });
    }
  };
  walk(menus, []);
  return out;
}

/** The commands matching `query` (fuzzy on title and group), best first; with no query, recent ones first. */
export function rankCommands(commands: Command[], query: string, recent: string[] = []): Command[] {
  const enabled = commands.filter(c => c.enabled);
  if (!query.trim()) {
    const order = new Map(recent.map((id, i) => [id, i]));
    return [...enabled].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) || a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
  }
  // fuzzyFilter matches whole strings: try the title alone, then group and title together.
  const hits = new Map<Command, number>();
  for (const hit of fuzzyFilter(enabled.map(c => c.title), query, 500)) {
    for (const c of enabled) if (c.title === hit.item) hits.set(c, Math.max(hits.get(c) ?? -Infinity, hit.score + 1000));
  }
  for (const hit of fuzzyFilter(enabled.map(c => `${c.group} ${c.title}`), query, 500)) {
    for (const c of enabled) if (`${c.group} ${c.title}` === hit.item) hits.set(c, Math.max(hits.get(c) ?? -Infinity, hit.score));
  }
  return [...hits.entries()].sort((a, b) => b[1] - a[1] || a[0].title.localeCompare(b[0].title)).map(([c]) => c);
}

// ---- Hotkeys ---------------------------------------------------------------

const HOTKEYS_KEY = 'slate-viewer.hotkeys';
const RECENT_KEY = 'slate-viewer.recent-commands';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

/** The person's hotkeys, by command id. */
export function hotkeysPref(): Record<string, string> {
  try {
    const value = JSON.parse(read(HOTKEYS_KEY) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string' && !!normalizeKeys(e[1])));
  } catch {
    return {};
  }
}

export function setHotkeysPref(hotkeys: Record<string, string>): void {
  write(HOTKEYS_KEY, JSON.stringify(hotkeys));
}

export function recentCommandsPref(): string[] {
  try {
    const value = JSON.parse(read(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function noteRecentCommand(id: string): void {
  write(RECENT_KEY, JSON.stringify([id, ...recentCommandsPref().filter(r => r !== id)].slice(0, 8)));
}

const MODIFIERS = ['Ctrl', 'Alt', 'Shift'];

/** A key name as the menus write it: letters upper case, digits, F-keys, named keys. */
function keyName(key: string, code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return key;
  const named: Record<string, string> = {
    ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Enter: 'Enter', Backspace: 'Backspace',
    Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', ' ': 'Space',
  };
  if (named[key]) return named[key];
  const punctuation: Record<string, string> = {
    BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`',
    Minus: '-', Equal: '=', Backslash: '\\',
  };
  return punctuation[code] ?? null;
}

/** A key press as "Ctrl+Shift+K" (Cmd counts as Ctrl), or null for a bare modifier or a key that can't be one. */
export function eventKeys(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string | null {
  const name = keyName(event.key ?? '', event.code ?? '');
  if (!name) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  return [...parts, name].join('+');
}

/** "shift+ctrl+k" → "Ctrl+Shift+K"; null when it isn't a key combination. */
export function normalizeKeys(text: string): string | null {
  const parts = text.split('+').map(p => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const key = parts.pop()!;
  const mods = parts.map(p => ({ ctrl: 'Ctrl', control: 'Ctrl', cmd: 'Ctrl', alt: 'Alt', option: 'Alt', shift: 'Shift' } as Record<string, string>)[p.toLowerCase()]);
  if (mods.some(m => !m)) return null;
  const name = key.length === 1 ? key.toUpperCase() : key;
  return [...MODIFIERS.filter(m => mods.includes(m)), name].join('+');
}

/**
 * Whether a hotkey can be one: it needs Ctrl or Alt (or is an F-key), so typing never sets one off,
 * and on the website it may not be a key the browser keeps for itself (it never reaches the page).
 * Returns the reason it can't, or "".
 */
export function hotkeyProblem(keys: string, web: boolean): string {
  const parts = keys.split('+');
  const key = parts[parts.length - 1];
  const ctrl = parts.includes('Ctrl'), alt = parts.includes('Alt'), shift = parts.includes('Shift');
  if (!ctrl && !alt && !/^F\d+$/.test(key)) return 'Use Ctrl or Alt with the key (or an F key), so typing never sets it off.';
  if (web && ctrl && !alt && ['T', 'N', 'W'].includes(key)) return `The browser keeps ${keys} for itself, so a page never sees it. Choose another.`;
  if (web && ctrl && !alt && !shift && ['Tab', 'L', 'R', '0'].includes(key)) return `The browser keeps ${keys} for itself. Choose another.`;
  if (!ctrl && alt && !shift && ['Left', 'Right'].includes(key)) return `${keys} is Back or Forward.`;
  return '';
}
