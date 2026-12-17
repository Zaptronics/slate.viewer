// Your own theme (0.99.0, Obsidian release I): pick colours and fonts on top of Light, Dark or
// Paper. The choices are kept as a small object (in the browser, and with the account on the
// website so every browser has them) and drawn as one generated style sheet: the app's own
// colours (--side-*) and Slate's (--panel, --text, --accent...) all follow from a handful of
// picks, so the sidebar, menus, dialogs and the page always match.
//
// Only checked values reach the style sheet: colours as #rrggbb, fonts from the list below or a
// font name of plain letters, digits, spaces and hyphens. Nothing a person types becomes CSS.

export type ThemeBase = 'light' | 'dark' | 'paper';

export interface CustomTheme {
  base: ThemeBase;
  /** Links, buttons, the current row. */
  accent?: string;
  /** The page. */
  background?: string;
  /** The text on the page. */
  text?: string;
  /** The sidebar, tool panels and title bar. */
  sidebar?: string;
  /** Keys of FONTS, or `custom:<name>` for a font on the person's computer. */
  bodyFont?: string;
  headingFont?: string;
  codeFont?: string;
  /** Reading text size in px (13-22); unset is Slate's 16. */
  textSize?: number;
  /** How wide reading text may run, in px (560-1400); unset fills the window. */
  readingWidth?: number;
  /** Line spacing, as a multiple of the text size (1.2-2.6); unset is Slate's 1.7 (0.99.1). */
  lineHeight?: number;
  /** Space between paragraphs, as a multiple of Slate's own (0-3); unset is 1 (0.99.1). */
  paragraphSpacing?: number;
}

export const FONTS: { key: string; label: string; stack: string }[] = [
  { key: 'sans', label: 'Sans serif (the usual)', stack: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' },
  { key: 'humanist', label: 'Humanist sans', stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' },
  { key: 'rounded', label: 'Rounded sans', stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif' },
  { key: 'serif', label: 'Serif', stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif' },
  { key: 'oldstyle', label: 'Old style serif', stack: '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052, Palatino, serif' },
  { key: 'slab', label: 'Slab serif', stack: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif' },
  { key: 'mono', label: 'Monospace', stack: '"Cascadia Code", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace' },
];

export const BASES: { value: ThemeBase; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'paper', label: 'Paper' },
];

/** Each base's own colours, so the editor's colour boxes start from what shows. */
export const BASE_COLOURS: Record<ThemeBase, Required<Pick<CustomTheme, 'accent' | 'background' | 'text' | 'sidebar'>>> = {
  light: { accent: '#5f3b9d', background: '#fbfcfd', text: '#2e2935', sidebar: '#f6f7f9' },
  dark: { accent: '#c2a3ed', background: '#211e26', text: '#e9e4ef', sidebar: '#1d1a22' },
  paper: { accent: '#173f85', background: '#e2dccf', text: '#16130f', sidebar: '#dad4c5' },
};

export const TEXT_SIZE_MIN = 13;
export const TEXT_SIZE_MAX = 22;
export const READING_WIDTH_MIN = 560;
export const READING_WIDTH_MAX = 1400;
export const LINE_HEIGHT_MIN = 1.2;
export const LINE_HEIGHT_MAX = 2.6;
export const PARAGRAPH_SPACING_MIN = 0;
export const PARAGRAPH_SPACING_MAX = 3;

function decimal(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value)) * 100) / 100 : undefined;
}

const COLOUR = /^#[0-9a-f]{6}$/i;
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 -]{0,47}$/;

function colour(value: unknown): string | undefined {
  return typeof value === 'string' && COLOUR.test(value) ? value.toLowerCase() : undefined;
}

function font(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (FONTS.some(f => f.key === value)) return value;
  const name = value.startsWith('custom:') ? value.slice(7).trim() : '';
  return FONT_NAME.test(name) ? `custom:${name}` : undefined;
}

function whole(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : undefined;
}

/** A theme as kept (from the browser or the account), checked; null when it isn't one. */
export function readTheme(value: unknown): CustomTheme | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const base: ThemeBase = v.base === 'dark' || v.base === 'paper' ? v.base : 'light';
  const out: CustomTheme = { base };
  const set = <K extends keyof CustomTheme>(key: K, got: CustomTheme[K] | undefined) => { if (got !== undefined) out[key] = got; };
  set('accent', colour(v.accent));
  set('background', colour(v.background));
  set('text', colour(v.text));
  set('sidebar', colour(v.sidebar));
  set('bodyFont', font(v.bodyFont));
  set('headingFont', font(v.headingFont));
  set('codeFont', font(v.codeFont));
  set('textSize', whole(v.textSize, TEXT_SIZE_MIN, TEXT_SIZE_MAX));
  set('readingWidth', whole(v.readingWidth, READING_WIDTH_MIN, READING_WIDTH_MAX));
  set('lineHeight', decimal(v.lineHeight, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX));
  set('paragraphSpacing', decimal(v.paragraphSpacing, PARAGRAPH_SPACING_MIN, PARAGRAPH_SPACING_MAX));
  return out;
}

/** The CSS font-family for a font choice; '' for none. */
export function fontStack(choice: string | undefined): string {
  if (!choice) return '';
  const known = FONTS.find(f => f.key === choice);
  if (known) return known.stack;
  const name = choice.startsWith('custom:') ? choice.slice(7) : '';
  return FONT_NAME.test(name) ? `"${name}", ${FONTS[0].stack}` : '';
}

const mix = (a: string, share: number, b: string) => `color-mix(in srgb, ${a} ${share}%, ${b})`;

/**
 * The custom properties for a theme: `app` for the page (the Viewer's --side-* and --app-bg) and
 * `slate` for every Slate editor host (--panel, --text, --accent...). Only what the theme changes.
 */
export function themeVariables(theme: CustomTheme): { app: Record<string, string>; slate: Record<string, string> } {
  const t = readTheme(theme) ?? { base: 'light' as ThemeBase };
  const base = BASE_COLOURS[t.base];
  const app: Record<string, string> = {};
  const slate: Record<string, string> = {};
  const page = t.background ?? base.background;
  const side = t.sidebar ?? base.sidebar;
  const ink = t.text ?? base.text;
  if (t.accent) {
    app['--side-accent'] = t.accent;
    app['--side-accent-soft'] = mix(t.accent, 16, side);
    slate['--accent'] = t.accent;
    slate['--accent-strong'] = t.accent;
    slate['--accent-soft'] = mix(t.accent, 14, page);
  }
  if (t.background) {
    app['--app-bg'] = t.background;
    slate['--panel'] = t.background;
    slate['--bg'] = mix(t.background, 94, ink);
    slate['--panel-muted'] = mix(t.background, 95, ink);
    slate['--panel-hover'] = mix(t.background, 90, ink);
    slate['--border'] = mix(t.background, 84, ink);
    slate['--border-strong'] = mix(t.background, 74, ink);
  }
  if (t.text) {
    slate['--text'] = t.text;
    slate['--text-muted'] = mix(t.text, 68, page);
  }
  if (t.sidebar || t.text) {
    app['--side-bg'] = side;
    app['--side-bar'] = mix(side, 92, ink);
    app['--side-fg'] = ink;
    app['--side-muted'] = mix(ink, 66, side);
    app['--side-border'] = mix(side, 84, ink);
    app['--side-hover'] = mix(side, 92, ink);
    app['--side-input'] = mix(side, 55, page);
  }
  const body = fontStack(t.bodyFont);
  const heading = fontStack(t.headingFont);
  const code = fontStack(t.codeFont);
  if (body) slate['--font-body'] = body;
  if (heading) slate['--font-heading'] = heading;
  if (code) slate['--font-editor'] = code;
  if (t.textSize) slate['--text-size'] = `${t.textSize}px`;
  if (t.readingWidth) slate['--reading-width'] = `${t.readingWidth}px`;
  if (t.lineHeight) slate['--line-height'] = String(t.lineHeight);
  if (t.paragraphSpacing !== undefined) slate['--paragraph-spacing'] = String(t.paragraphSpacing);
  return { app, slate };
}

function block(selector: string, vars: Record<string, string>): string {
  const lines = Object.entries(vars).map(([name, value]) => `  ${name}: ${value};`);
  return lines.length ? `${selector} {\n${lines.join('\n')}\n}\n` : '';
}

/**
 * The style sheet for a theme. Its selectors outrank the built-in themes' (:root[data-theme=...]
 * and .slate-editor-host[data-theme=...]) only while <html data-custom-theme> is set.
 */
export function themeStyleSheet(theme: CustomTheme): string {
  const { app, slate } = themeVariables(theme);
  return block('html[data-custom-theme][data-theme]', app)
    + block('html[data-custom-theme] .slate-editor-host, html[data-custom-theme] .slate-editor-host[data-theme]', slate);
}

// A constructed style sheet, as Slate's diagram zoom and Mermaid use: the website's Content
// Security Policy refuses <style> elements without its nonce, but lets a page build sheets itself.
let sheet: CSSStyleSheet | null = null;

/** Draws `theme` on the page, or takes the custom theme away with null. */
export function showCustomTheme(theme: CustomTheme | null): void {
  const root = document.documentElement;
  if (!theme) {
    delete root.dataset.customTheme;
    if (sheet) sheet.replaceSync('');
    return;
  }
  if (typeof CSSStyleSheet !== 'function' || !('replaceSync' in CSSStyleSheet.prototype) || !Array.isArray(document.adoptedStyleSheets)) return;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.replaceSync(themeStyleSheet(theme));
  root.dataset.customTheme = '';
}

/** True when a theme changes nothing from its base. */
export function isPlainTheme(theme: CustomTheme): boolean {
  return Object.keys(theme).every(key => key === 'base');
}
