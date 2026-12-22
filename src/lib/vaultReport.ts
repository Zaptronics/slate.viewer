// The Obsidian import report (0.88.0, Obsidian release D): a note written into the vault's folder
// after Import Obsidian Vault, or by Check Folder as Obsidian Vault, from what the space
// (Metatrash 0.131.0 vault-report) or the desktop app (vault.rs) found, and what an import left out.

import type { VaultImportTotal, VaultSkipped } from './vaultZip';

/** GET .../vault-report and the desktop's vault_report answer. */
export interface VaultReport {
  folder: string;
  notes: number;
  otherFiles: number;
  obsidianFolders: string[];
  unresolved: { file: string; link: string }[];
  unresolvedCount: number;
  unsupported: { kind: string; files: string[]; count: number }[];
}

/** The note's name; a check leaves notes starting with it out. */
export const REPORT_NAME = 'Obsidian import report';

const FEATURES: Record<string, string> = {
  canvas: 'Canvas boards (`.canvas`) open as boards: their cards, notes, pictures, links, groups and lines all show and can be moved and edited. Anything a plugin added to a board stays in the file but isn\'t drawn.',
  base: 'Obsidian bases (`.base`) open as lenses, with their views as tabs (tables, cards, lists and Kanban boards), and show inside notes as `![[name.base]]` or a ```` ```base ```` block. Filters, formulas, sorting, grouping and summaries work as in Obsidian; a click on a property changes that note, and the buttons above a view change the lens itself.',
  excalidraw: 'Excalidraw drawings (`.excalidraw` and `.excalidraw.md`) open as drawings you can look at and draw on, and show inside notes as `![[name.excalidraw]]`. Pictures, words and links in them all come along.',
  kanban: "Kanban plugin boards show as ordinary headings and to-do lists, which still work. Collumii's own boards are a lens's Kanban view: each card is a note, each column a value of a property such as status, and dragging a card changes it.",
  dataview: "Dataview queries show as code: Collumii doesn't run them. A dashboard card (a `card` block) can list and count notes instead.",
  tasks: 'Tasks plugin queries show as code. The to-dos themselves are ordinary to-dos and work as usual.',
  query: 'Embedded searches (`query` blocks) show as code. Search (Ctrl+Shift+F) finds the same notes.',
  templater: "Templater commands (`<% %>`) aren't run; they stay as written.",
  templateWords: "Obsidian's `{{date}}`, `{{time}}` and `{{title}}` aren't filled in. Collumii's templates use `{{@today:YYYY-MM-DD}}`, `{{@now:HH:mm}}` and `{{@title}}`.",
};

const KIND_TITLES: Record<string, string> = {
  canvas: 'Canvas boards', base: 'Bases', excalidraw: 'Excalidraw drawings', kanban: 'Kanban boards',
  dataview: 'Dataview queries', tasks: 'Tasks queries', query: 'Embedded searches', templater: 'Templater commands', templateWords: 'Obsidian template words',
};

const SKIP_TITLES: Record<string, string> = {
  obsidian: "Obsidian's settings folder", trash: "Obsidian's trash", hidden: 'Hidden files', name: 'Names Collumii can\'t use',
  exists: 'Already here (nothing was replaced)', clash: 'Clashing with a folder or file', locked: 'In read-only folders',
  size: 'Too big', stored: 'Not stored this time (send the zip again later)', type: "Files that couldn't be read", space: 'Over the space\'s room for files',
};
const SKIP_ORDER = ['stored', 'exists', 'name', 'clash', 'locked', 'size', 'space', 'type', 'hidden', 'obsidian', 'trash'];

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/** A link from the report (in `folder`) to `path` (relative to the space): the path inside the folder, %-escaped where Markdown needs it. */
function linkTo(path: string, folder: string): string {
  const rel = path.startsWith(folder) ? path.slice(folder.length) : path;
  const name = rel.slice(rel.lastIndexOf('/') + 1).replace(/\.(md|markdown)$/i, '');
  const target = rel.split('/').map(part => encodeURIComponent(part).replace(/%2F/g, '/')).join('/');
  return `[${name.replace(/([[\]\\*_`])/g, '\\$1')}](${target})`;
}

const code = (text: string) => (text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``);

/**
 * The report note's text. `imported` is the import's totals (null for a check), `zipName` the zip,
 * `when` the day in words.
 */
export function reportText(report: VaultReport, imported: VaultImportTotal | null, zipName: string, when: string): string {
  const folder = report.folder;
  const where = folder ? code(folder) : 'the top of the space';
  const out: string[] = [`# ${REPORT_NAME}`, ''];
  if (imported) {
    out.push(`Imported **${zipName.replace(/([*_`[\]])/g, '\\$1')}** into ${where} on ${when}: ${plural(imported.notes, 'note')} and ${plural(imported.imported - imported.notes, 'other file')} came in${imported.parts > 1 ? `, sent in ${imported.parts} parts` : ''}.`);
  } else {
    out.push(`Checked ${where} on ${when}: ${plural(report.notes, 'note')} and ${plural(report.otherFiles, 'other file')}.`);
  }
  out.push('', 'Your files keep the names and folders they had in Obsidian. Links and embeds between notes, callouts, tags, maths and the rest of Obsidian\'s Markdown work here as they do there. Below is what needs a look.');

  const shown = imported ? imported.skipped : [];
  if (shown.length) {
    out.push('', '## Left out', '');
    const groups = new Map<string, VaultSkipped[]>();
    for (const s of shown) groups.set(s.why, [...(groups.get(s.why) ?? []), s]);
    const order = [...SKIP_ORDER, ...[...groups.keys()].filter(k => !SKIP_ORDER.includes(k))];
    for (const why of order) {
      const items = groups.get(why);
      if (!items) continue;
      if (why === 'obsidian' || why === 'trash') {
        out.push(`- **${SKIP_TITLES[why]}**: ${plural(items.length, 'file')}, left behind on purpose.`);
        continue;
      }
      out.push(`- **${SKIP_TITLES[why] ?? why}** (${items.length.toLocaleString('en')}):`);
      for (const s of items.slice(0, 50)) out.push(`  - ${code(s.path)}: ${s.reason}`);
      if (items.length > 50) out.push(`  - and ${plural(items.length - 50, 'more')}`);
    }
  }

  out.push('', "## Links that don't reach a file", '');
  if (report.unresolvedCount === 0) {
    out.push('None: every link and embed finds its file.');
  } else {
    out.push(`${plural(report.unresolvedCount, 'link')} find nothing. Often the file was never there in Obsidian either, or it was left out above. Edit the note to fix the link, or make the missing note.`, '');
    let last = '';
    for (const { file, link } of report.unresolved) {
      if (file !== last) out.push(`- ${linkTo(file, folder)}`);
      last = file;
      out.push(`  - ${code(link)}`);
    }
    if (report.unresolvedCount > report.unresolved.length) out.push('', `…and ${plural(report.unresolvedCount - report.unresolved.length, 'more')}.`);
  }

  if (report.unsupported.length) {
    out.push('', '## Shown differently from Obsidian', '');
    for (const f of report.unsupported) {
      out.push(`### ${KIND_TITLES[f.kind] ?? f.kind}`, '', FEATURES[f.kind] ?? '', '');
      for (const file of f.files) out.push(`- ${linkTo(file, folder)}`);
      if (f.count > f.files.length) out.push(`- …and ${plural(f.count - f.files.length, 'more')}`);
      out.push('');
    }
    out.pop();
  }

  if (!imported && report.obsidianFolders.length) {
    out.push('', "## Obsidian's own folders", '', `Found ${report.obsidianFolders.map(code).join(', ')}. Collumii leaves them alone and keeps them hidden. Once you no longer open this folder in Obsidian, you can delete them.`);
  }

  out.push('', '---', '', 'Check again any time with **File > Check Folder as Obsidian Vault**. This note is left out of the check.', '');
  return out.join('\n');
}

/** Where the report goes (relative): in `folder`, written over at each import or check. */
export function reportPath(folder: string): string {
  return `${folder}${REPORT_NAME}.md`;
}
