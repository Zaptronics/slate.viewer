import type { Component } from 'svelte';
import type { Account, AccountSpace, Notice, Security } from './siteAccount';

export type RunChange = (work: () => Promise<Notice>, after?: (n: Notice) => void | Promise<void>) => Promise<void>;
export interface SettingsPanelProps { acct: Account; busy: boolean; run: RunChange }
export interface SecurityPanelProps { security: Security; busy: boolean; run: RunChange }
/** Optional controls supplied by a compiled edition for the website header. */
export interface HeaderAdditionProps { signedIn: boolean; account: string }
export interface HeaderAddition { id: string; component: Component<HeaderAdditionProps> }
export interface SettingsAddition {
  id: string; label: string; pages: { id: string; label: string }[];
  component: Component<SettingsPanelProps>;
  visible: (account: Account | null) => boolean;
}
/**
 * A page an edition adds to an owned space's settings (0.47.0), after General, Members and Ownership:
 * #settings/spaces/<space>/<id>. visible decides for which spaces it shows, such as an organisation's
 * spaces for its admins.
 */
export interface SpacePageProps { acct: Account; space: AccountSpace; busy: boolean; run: RunChange }
export interface SpacePageAddition {
  id: string; label: string; component: Component<SpacePageProps>;
  visible: (account: Account, space: AccountSpace) => boolean;
}
export interface SecurityAddition {
  id: string; label: string; component: Component<SecurityPanelProps>;
  count?: (security: Security) => number | undefined;
}
/**
 * The service's name and wordmark on the website (0.38.0): the header's home link and the
 * page title. The public edition is Metatrash, shown as the text wordmark; an edition may give
 * its own name and a wordmark component (an inline SVG, sized by the header's .brand rule).
 */
export interface Brand {
  name: string; wordmark?: Component; footerMarks?: Record<string, FooterMark>; spaceOffer?: SpaceOffer;
  gettingStarted?: GettingStartedWords;
  /** The account menu's help row (0.103.0), such as the edition's docs; absent hides it. */
  help?: HelpLink;
}
export interface HelpLink { label: string; text: string; href: string }
/**
 * The getting-started wizard's words that differ by site (0.103.0). Absent keeps the public
 * edition's.
 */
export interface GettingStartedWords {
  /** The welcome before step 1 (0.104.0): its heading, and its paragraphs (the first larger). */
  welcomeTitle?: string;
  welcomeText?: string[];
  /** Step 1, after "Your username is public…": why one is needed now. */
  usernameWhy?: string;
  /** Step 1's checkbox: the getting started guide (written to the Private space, else the first space). */
  guideBox?: string;
  /** Step 2: how a space differs from the Private space (or what a space is, where there is none). */
  spaceWhy?: string;
}
/**
 * What Settings → Spaces shows in place of the count and the Create space form when the account
 * can't create a space without a plan (0.43.0; the server's createNeeds): the edition's offer,
 * such as a free trial. Without one the page shows the server's own words.
 */
export interface SpaceOffer { heading: string; text: string; button: string; href: string }
/**
 * A mark people can put in a page footer as :name: (0.40.0), next to the built-in :metatrash:,
 * such as the edition's own wordmark. `render` returns a fresh node each time (footer.ts); the
 * footer is never part of the document. `label` names it in Folder Properties' footer hint.
 */
export interface FooterMark { label: string; render: () => Node }
/**
 * Guide characters beside a guided tour's bubble (Viewer 0.73.0). The public edition shows the
 * bubble alone; an edition may draw its own characters: `who` speaks this step (a name from the
 * tour's cast, or 'agent'), `cameo` says a line too, `finished` on the closing card.
 */
export interface TourGuideProps { who: string; cameo?: string; finished: boolean; cast: string[] }
export interface TourGuide { component: Component<TourGuideProps> }
/**
 * A ready-made set of notes an edition offers through File → New from Business Template… (0.101.0): a folder
 * with its AGENTS.md, a base with its views (board, calendar, tasks, Gantt, chart), a template for
 * new notes and a few examples. `files` are paths inside the new folder; in names and texts,
 * {{folder}} is the folder's name, {{path}} its path from the top of the space (for a base's
 * file.inFolder), and {{today}}, {{today+3}}, {{today-2}} are dates.
 */
export interface BusinessTemplate {
  id: string;
  name: string;
  description: string;
  /** The folder's name, suggested (the person may change it). */
  folder: string;
  files: Record<string, string>;
  /** The file to open once made (a path inside the folder). */
  open?: string;
  /** The folder's settings: the templates New from Template offers there and the one New File starts from. */
  settings?: { templates?: string[]; defaultTemplate?: string };
}
