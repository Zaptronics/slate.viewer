// The getting started guide (0.103.0): a page and a hands-on guided tour that the getting-started
// wizard writes for a new account: in the first space they made in the wizard, or else in their
// Private space (0.105.0, Dave). The page welcomes them and has a Start Tour link
// (#tour/getting-started), which the app draws as a button. A Private space only ever opens
// beside another space, where a tour would look for its file and make its note, so the page there
// has no tour: it says the tour waits in the first space they make;
// the tour shows the parts of the app they need first and has them make a note and a folder
// themselves (`reading: false`: the tour leaves Editing on and stays on the note they made).
// The words are the edition's name and help link, so every site gets its own.

import type { Brand } from './editionTypes';

export const GUIDE_PAGE = 'Getting started.md';
export const GUIDE_TOUR = 'tours/getting-started.md';

export interface GuidePlace {
  /** The guide goes in the account's Private space (true: the page alone, no tour) or in a space they made (false). */
  privateSpace: boolean;
  /** The space's name as people see it. */
  spaceName: string;
  /** The guide is in a space they made and they have a Private space too (0.105.0). */
  privateToo?: boolean;
}

/** A YAML double-quoted scalar: tour text never needs more than this. */
const q = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** The guide's files by path relative to the space: the page first. */
export function gettingStartedFiles(brand: Brand, place: GuidePlace): Record<string, string> {
  const name = brand.name;
  const help = brand.help;
  const here = place.privateSpace
    ? `This is your **Private space**. Only you can ever see what's in it, so it's the place for notes, drafts, lists and anything you want to keep to yourself.`
    : `This is **${place.spaceName}**, your first space. It's yours to fill: notes, files, lists and forms, and the people you invite work on them with you.${place.privateToo ? ` You have a **Private space** too, that only you can ever see: the padlock on the left opens it beside whichever space you're in.` : ''}`;
  const page = [
    `# Welcome to your ${name} space 👋`,
    '',
    here,
    '',
    ...(place.privateSpace ? [
      '> [!example] Your tour is waiting',
      `> Press Ctrl+Shift+P, choose Getting Started and make your first space: a two-minute tour of ${name} will be waiting in it. You'll make your first note and folder as you go.`,
    ] : [
      '[Start Tour](#tour/getting-started)',
      '',
      `Two minutes to find your way around. You'll make your first note and folder as you go.`,
    ]),
    '',
    '> [!tip] Reading or editing?',
    `> Pages open for **reading**, so nothing changes by accident. Switch on **Editing** at the top whenever you want to write.`,
    '',
    '## Five things to try',
    '',
    '1. **Write a note.** Switch on Editing, choose New file in Files and start typing. Notes save as you go.',
    '2. **Type / in a note.** A menu opens with to-do lists, tables, callouts, diagrams, maths and more.',
    '3. **Keep things tidy.** Choose New folder in Files, then drag notes onto it.',
    place.privateSpace
      ? '4. **Work with other people.** Make a space in Settings, invite people to it, and choose whether each of them can read, change data or edit.'
      : '4. **Invite people.** Settings is where you invite people to this space and choose whether each of them can read, change data or edit.',
    '5. **Switch spaces.** Change Space at the top lists every space you have, and the spaces shared with you.',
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
    place.privateSpace
      ? 'You can delete this page whenever you like.'
      : 'You can delete this page whenever you like. The tour stays in the tours folder, so you can take it again.',
    '',
  ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n');

  const steps: string[][] = [
    ['welcome', 'doc', '', `Welcome to ${name}! This page is yours to keep or delete. Let's find our way around: choose Next.`],
    ['editing', 'editing', 'editing-on', `Pages open for reading, so nothing changes by accident. Switch on Editing here to make changes.`],
    ['files', 'panel-files', '', `Files lists everything in this space. Open it any time from this button.`],
    ['note', 'new-note', 'note-created', `Now make your first note: choose New file, type a name and press Enter.`],
    ['write', 'doc', '', `Your note is open. Type anything you like: it saves as you go, and Ctrl+S saves straight away.`],
    ['folder', 'new-folder', 'folder-created', `Folders keep things tidy. Choose New folder, give it a name and press Enter. You can drag notes onto it later.`],
    ['spaces', 'spaces', '', `Change Space switches between your spaces: ${place.privateToo ? 'your Private space, ' : ''}the spaces you make and the ones people share with you.`],
    ['account', 'account', 'menu-opened account', `Your account menu is here. Open it to carry on.`],
    ['settings', 'settings', '', help
      ? `Settings is where you make spaces, invite people, connect AI apps and choose how you sign in. Just below it, ${help.label} answer any question about ${name}.`
      : `Settings is where you make spaces, invite people, connect AI apps and choose how you sign in.`],
    ['done', 'doc', '', `That's the tour! Come back to this page any time from Files, and choose Start Tour to take it again.`],
  ];
  const tour = [
    '---',
    'tour: getting-started',
    `title: ${q('Getting started')}`,
    `summary: ${q(`Find your way around ${name}, and make your first note and folder.`)}`,
    'reading: false',
    'characters: false',
    `start: ${q(GUIDE_PAGE)}`,
    'steps:',
    ...steps.flatMap(([id, point, wait, say], i) => [
      `  - id: ${id}`,
      '    who: guide',
      ...(i === 0 ? [`    open: ${q(GUIDE_PAGE)}`] : []),
      ...(point === 'panel-files' || point === 'new-note' || point === 'new-folder' ? ['    panel: files'] : []),
      `    point: ${point}`,
      ...(wait ? [`    wait: ${wait}`] : []),
      `    say: ${q(say)}`,
      ...(i === steps.length - 1 ? ['    done: true'] : []),
    ]),
    '---',
    '',
    `The getting started tour that ${GUIDE_PAGE} starts. Delete this file and the page's Start Tour link stops working.`,
    '',
  ].join('\n');
  return place.privateSpace ? { [GUIDE_PAGE]: page } : { [GUIDE_PAGE]: page, [GUIDE_TOUR]: tour };
}
