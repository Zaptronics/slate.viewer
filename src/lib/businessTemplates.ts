// File → New from Business Template… (0.101.0): the files of an edition's ready-made business setup (editionTypes.ts
// BusinessTemplate), named and filled in for the folder they go in. Plain functions, tested in
// tests/views.test.mjs.

import type { BusinessTemplate } from './editionTypes';

const pad = (n: number) => String(n).padStart(2, '0');

function dateText(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Text with {{folder}}, {{path}} (the folder from the top of the space), {{today}} and {{today+N}} / {{today-N}} filled in. */
export function fillTemplateText(text: string, folder: string, now = new Date(), path = folder): string {
  return text
    .replace(/\{\{folder\}\}/g, folder)
    .replace(/\{\{path\}\}/g, path)
    .replace(/\{\{today(?:([+-])(\d{1,4}))?\}\}/g, (_m, sign: string | undefined, n: string | undefined) => dateText(now, sign ? (sign === '-' ? -1 : 1) * Number(n) : 0));
}

/** Why a folder name can't be used, or null. */
export function templateFolderProblem(name: string): string | null {
  const n = name.trim();
  if (!n) return 'The folder needs a name.';
  if (/[\\/:*?"<>|]/.test(n) || n.startsWith('.')) return 'A folder name can\'t start with a dot or have \\ / : * ? " < > | in it.';
  return null;
}

/**
 * The files to write, as paths from `parent` (a folder of the space, '' for the top, no slashes at
 * the ends) with their texts; AGENTS.md first, so the folder is described from the start, and its
 * settings last.
 */
export function templateFiles(template: BusinessTemplate, folder: string, parent: string, now = new Date(), settingsFile = '.mt.json'): { path: string; text: string }[] {
  const at = parent ? `${parent}/${folder}` : folder;
  const out = Object.entries(template.files).map(([path, text]) => ({
    path: `${at}/${fillTemplateText(path, folder, now, at).replace(/^\/+/, '')}`,
    text: fillTemplateText(text, folder, now, at),
  }));

  out.sort((a, b) => Number(b.path.endsWith('/AGENTS.md')) - Number(a.path.endsWith('/AGENTS.md')) || a.path.split('/').length - b.path.split('/').length);
  // The settings last, once the templates they name are there.
  if (template.settings && Object.keys(template.settings).length) out.push({ path: `${at}/${settingsFile}`, text: `${JSON.stringify(template.settings, null, 2)}\n` });
  return out;
}

/** The folders to make, outermost first, for a desktop folder (the website makes them itself). */
export function templateFolders(paths: string[]): string[] {
  const out: string[] = [];
  for (const p of paths) {
    const parts = p.split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i++) {
      const f = parts.slice(0, i).join('/');
      if (!out.includes(f)) out.push(f);
    }
  }
  return out;
}
