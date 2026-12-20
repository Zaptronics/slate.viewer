// The getting started guide (0.103.0): a page and a hands-on guided tour that the getting-started
// wizard writes for a new account. Since 0.106.0 (Dave) there is one guide, in the Private space,
// whether or not they made a space in the wizard (where the site has no Private spaces, it goes in
// the space they made). A Private space only ever opens beside another space, so its tour plays
// there: it points at the Private space's own section and has them make their first note and
// folder in it (App.svelte plays a tour started from a Private page in the Private space).
// The page welcomes them and has a Start Tour link (#tour/getting-started), which the app draws as
// a button. `reading: false`: the tour leaves Editing on and stays on the note they made.
// The words are the edition's name and help link, so every site gets its own.

import type { Brand } from './editionTypes';

export const GUIDE_PAGE = 'Getting started.md';
export const GUIDE_TOUR = 'tours/getting-started.md';

export interface GuidePlace {
  /** The guide goes in the account's Private space (true) or, on a site without them, in a space they made. */
  privateSpace: boolean;
  /** The space's name as people see it. */
  spaceName: string;
}

/** A YAML double-quoted scalar: tour text never needs more than this. */
const q = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** The guide's files by path relative to the space: the page first. */
export function gettingStartedFiles(brand: Brand, place: GuidePlace): Record<string, string> {
  const name = brand.name;
  const help = brand.help;
  const own = place.privateSpace;
  const here = own
    ? `This is your **Private space**. Only you can ever see what's in it, so it's the place for notes, drafts, lists and anything you want to keep to yourself. It sits beside whichever space you're in: the padlock on the left opens it.`
    : `This is **${place.spaceName}**, your first space. It's yours to fill: notes, files, lists and forms, and the people you invite work on them with you.`;
  const page = [
    `# Welcome to your ${name} space 👋`,
    '',
    here,
    '',
    '[Start Tour](#tour/getting-started)',
    '',
    `Two minutes to find your way around. You'll make your first note and folder as you go.`,
    '',
    '> [!tip] Reading or editing?',
    `> Pages open for **reading**, so nothing changes by accident. Switch on **Editing** at the top whenever you want to write.`,
    '',
    '## Five things to try',
    '',
    `1. **Write a note.** Switch on Editing, choose New file in ${own ? 'your Private space' : 'Files'} and start typing. Notes save as you go.`,
    '2. **Type / in a note.** A menu opens with to-do lists, tables, callouts, diagrams, maths and more.',
    '3. **Keep things tidy.** Choose New folder, then drag notes onto it.',
    own
      ? '4. **Work with other people.** Make a space in Settings, invite people to it, and choose whether each of them can read, change data or edit.'
      : '4. **Invite people.** Settings is where you invite people to this space and choose whether each of them can read, change data or edit.',
    '5. **Find any command.** Press **Ctrl+Shift+P** and type what you want: Getting Started is there too, to make another space with this wizard.',
    '',
    '## Ideas for your first notes',
    '',
    '| Try | Why it helps |',
    '| --- | --- |',
    '| Meeting notes | Type /Today for the date, then jot down who said what and what happens next. |',
    '| A to-do list | Type /To-do for a box you can tick. ==Highlight== what matters most. |',
    '| A plan on a page | Type /Diagram and a flowchart draws itself from a few words. |',
    '| A table | Type /Table for rows and columns: prices, contacts, a reading list. |',
    '',
    help
      ? `> [!question] Stuck?\n> [${help.label}](${help.href}) explain everything ${name} does. Your account menu (the person at the top right) has them too, along with Settings.`
      : `> [!question] Stuck?\n> Your account menu (the person at the top right) has Settings: your spaces, sharing, connected apps and how you sign in.`,
    '',
    '---',
    '',
    `You can delete this page whenever you like. The tour stays in the tours folder, so you can take it again.`,
    '',
  ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n');

  // [id, point, wait, say]; a step pointing into a side panel opens it first. Since 0.107.0 (Dave)
  // each thing the tour has them open gets its own step that rings it: the name box New file and New
  // folder open, Change Space's list and Settings, so the bubble moves out of their way. "a|b"
  // points at a, or at b when a isn't open (Back to the step after the box closed).
  const p = own ? 'private-' : '';
  const settingsWords = help
    ? `Everything about your account lives here: your spaces and who can use them, connected apps and how you sign in. Any question about ${name}? ${help.label} are in the account menu, just below Settings.`
    : `Everything about your account lives here: your spaces and who can use them, connected apps and how you sign in.`;
  const steps: string[][] = [
    ['welcome', 'doc', '', `Welcome to ${name}! This page is yours to keep or delete. Let's find our way around: choose Next.`],
    ['editing', 'editing', 'editing-on', `Pages open for reading, so nothing changes by accident. Switch on Editing here to make changes.`],
    own
      ? ['files', 'panel-private', '', `This is your Private space: only you can see what's in it. It stays here beside whichever space you open.`]
      : ['files', 'panel-files', '', `Files lists everything in this space. Open it any time from this button.`],
    ['note', `${p}new-note`, 'naming note', `Now make your first note. Choose New file.`],
    ['name', `name-box|${p}new-note`, 'note-created', `Type a name for your note and press Enter.`],
    ['write', 'doc', '', `Your note is open. Type anything you like: it saves as you go, and Ctrl+S saves straight away.`],
    ['folder', `${p}new-folder`, 'naming folder', `Folders keep things tidy. Choose New folder.`],
    ['folder-name', `name-box|${p}new-folder`, 'folder-created', `Give your folder a name and press Enter. You can drag notes onto it later.`],
    ['spaces', 'spaces', 'spaces-opened', `Change Space switches between your spaces. Open it to have a look.`],
    ['spaces-list', 'spaces-list|spaces', '', own
      ? `Here are the spaces you make and the ones people share with you. Pick one to switch. Files, at the top of the left side, lists the open space, and your Private space stays beside it.`
      : `Here are the spaces you make and the ones people share with you. Pick one any time to switch.`],
    ['account', 'account', 'menu-opened account', `Your account menu is here. Open it to carry on.`],
    ['settings', 'settings|account', 'settings-opened', `Settings is where you make spaces, invite people and connect AI apps. Choose Settings to open it.`],
    ['settings-dialog', 'settings-dialog', '', settingsWords],
    ['done', '', '', own
      ? `That's the tour, and you're all set! Next, try the five things on the Getting started page: Finish takes you there. It stays in your Private space, with Start Tour to take this tour again.`
      : `That's the tour, and you're all set! Next, try the five things on the Getting started page: Finish takes you there. Start Tour on it takes this tour again.`],
  ];
  // Skip on New file or its name box goes past the note (there isn't one) to New folder; on New
  // folder or its name box, to Change Space (0.107.0, Dave).
  const skipTo: Record<string, string> = { note: 'folder', name: 'folder', folder: 'spaces', 'folder-name': 'spaces' };
  const panelOf = (point: string) =>
    point === 'panel-private' || point.startsWith('private-') || point.includes('|private-') ? 'private'
      : point === 'panel-files' || /(^|\|)new-(note|folder)$/.test(point) ? 'files' : '';
  const tour = [
    '---',
    'tour: getting-started',
    `title: ${q('Getting started')}`,
    `summary: ${q(`Find your way around ${name}, and make your first note and folder.`)}`,
    'reading: false',
    'characters: false',
    `start: ${q(GUIDE_PAGE)}`,
    `finish: ${q(GUIDE_PAGE)}`,
    'steps:',
    ...steps.flatMap(([id, point, wait, say], i) => [
      `  - id: ${id}`,
      '    who: guide',
      ...(i === 0 ? [`    open: ${q(GUIDE_PAGE)}`] : []),
      ...(panelOf(point) ? [`    panel: ${panelOf(point)}`] : []),
      ...(point ? [`    point: ${q(point)}`] : []),
      ...(wait ? [`    wait: ${wait}`] : []),
      ...(skipTo[id] ? [`    skip-to: ${skipTo[id]}`] : []),
      `    say: ${q(say)}`,
      ...(i === steps.length - 1 ? ['    done: true'] : []),
    ]),
    '---',
    '',
    `The getting started tour that ${GUIDE_PAGE} starts. Delete this file and the page's Start Tour link stops working.`,
    '',
  ].join('\n');
  return { [GUIDE_PAGE]: page, [GUIDE_TOUR]: tour };
}

/**
 * The page the getting started wizard writes in the space they made (0.107.0, Dave: it was empty
 * while the guide went in the Private space): what a shared space is for, and how to bring people
 * in. No tour: the one in the Private space covers finding your way around.
 */
export function spaceWelcomeFiles(brand: Brand, spaceName: string): Record<string, string> {
  const name = brand.name;
  const page = [
    `# Welcome to ${spaceName} 🎉`,
    '',
    `This is your first space. Unlike your Private space, a space is for sharing: invite people and you all work on the same notes, lists and forms, each change saved as you go.`,
    '',
    '## Bring people in',
    '',
    `Open [Settings](#settings/spaces), choose **Sharing and settings** beside ${spaceName}, then **Members**. For each person you invite, choose what they can do:`,
    '',
    '| They can | Which means |',
    '| --- | --- |',
    '| **Read** | See everything, change nothing. |',
    '| **Change data** | Tick boxes, move cards, fill in tables and forms, but leave the pages themselves alone. |',
    '| **Edit** | Everything: write and rearrange pages, set up tables and forms. |',
    '',
    '## Make it yours',
    '',
    '- **Start a page for each thing you track:** a project, a client, a weekly meeting. Type / in a note for to-do lists, tables and diagrams.',
    '- **Keep it tidy with folders.** Drag notes onto a folder in Files.',
    `- **Lost?** Your Private space has a Getting started page with a tour of ${name}.`,
    '',
    '---',
    '',
    `This page is yours: change it into the front page of ${spaceName}, or delete it.`,
    '',
  ].join('\n');
  return { 'Welcome.md': page };
}
