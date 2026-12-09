<script lang="ts">
  // Links (0.86.0, Obsidian release B): for the open note, the notes linking to it (Markdown and
  // wiki links, each with the lines they are on), where it links (a wiki link to a note that
  // doesn't exist yet shows dimmed; a click makes it), and, when asked, notes that mention its
  // name or an alias without linking. The website asks Metatrash 0.129.0; the desktop app reads
  // the folder.
  import { basename } from './paths';
  import Section from './Section.svelte';
  import { displayName, isNewWindowClick, type OpenOptions } from './types';
  import type { LinksInfo } from './backend/types';

  interface Props {
    /** The open note relative to the folder, or null (no folder, or not a note in it). */
    current: string | null;
    /** Asks for the note's links; null means the server can't say. */
    load: (relative: string, unlinked: boolean) => Promise<LinksInfo | null>;
    /** Changes whenever the folder's files change, so the lists are asked for again. */
    stamp: unknown;
    onOpen: (relative: string, options: OpenOptions) => void;
    /** A wiki link that finds nothing yet: make the note. */
    onCreate: (name: string) => void;
  }

  let { current, load, stamp, onOpen, onCreate }: Props = $props();

  let info = $state<LinksInfo | null>(null);
  let loading = $state(false);
  let failed = $state(false);
  let showUnlinked = $state(false);
  let asked = 0;
  let again = $state(0);

  async function refresh(path: string | null, unlinked: boolean) {
    const mine = ++asked;
    if (!path) { info = null; failed = false; return; }
    loading = true;
    try {
      const got = await load(path, unlinked);
      if (mine !== asked) return;
      info = got;
      failed = got === null;
    } catch {
      if (mine === asked) { info = null; failed = true; }
    } finally {
      if (mine === asked) loading = false;
    }
  }

  $effect(() => {
    void stamp;
    void again;
    void refresh(current, showUnlinked);
  });

  const outgoingFiles = $derived(info?.outgoing.filter(o => o.path && !o.missing) ?? []);
  const outgoingMissing = $derived(info?.outgoing.filter(o => o.missing) ?? []);
</script>

<Section title="Links" detail={current ? displayName(basename(current)) : ''} tooltip="Links to and from the open note">
  {#snippet actions()}
    <button title="Read the links again" aria-label="Refresh links" onclick={() => again++}>↻</button>
  {/snippet}
  <div class="scroll">
    {#if !current}
      <p class="empty">Open a note to see its links.</p>
    {:else if failed}
      <p class="empty">Links aren't available here.</p>
    {:else if !info}
      <p class="empty">{loading ? 'Reading links…' : ''}</p>
    {:else}
      <h3>Linked from <span>{info.linkedFrom.length}</span></h3>
      {#each info.linkedFrom as file (file.path)}
        <button class="row file" title={file.path} onclick={event => onOpen(file.path, { newWindow: isNewWindowClick(event), line: file.lines?.[0]?.line })}>
          {displayName(basename(file.path))}<span class="where">{file.path}</span>
        </button>
        {#each file.lines ?? [] as line (line.line)}
          <button class="row line" onclick={event => onOpen(file.path, { newWindow: isNewWindowClick(event), line: line.line })}>{line.text}</button>
        {/each}
      {:else}
        <p class="empty">No notes link here yet.</p>
      {/each}

      <h3>Links out <span>{outgoingFiles.length + outgoingMissing.length}</span></h3>
      {#each outgoingFiles as link (link.path)}
        <button class="row file" title={link.path} onclick={event => onOpen(link.path!, { newWindow: isNewWindowClick(event) })}>
          {link.embed ? '↳ ' : ''}{displayName(basename(link.path!))}<span class="where">{link.path}</span>
        </button>
      {/each}
      {#each outgoingMissing as link (link.path ?? link.name)}
        {#if link.name}
          <button class="row file missing" title="No note called {link.name} yet. Click to make it." onclick={() => onCreate(link.name!)}>{link.name}<span class="where">not made yet</span></button>
        {:else}
          <span class="row file missing" title="{link.path} isn't in this folder">{link.path}<span class="where">missing</span></span>
        {/if}
      {/each}
      {#if outgoingFiles.length + outgoingMissing.length === 0}<p class="empty">This note links nowhere.</p>{/if}

      <h3>
        <button class="toggle" aria-expanded={showUnlinked} onclick={() => (showUnlinked = !showUnlinked)}>{showUnlinked ? '▾' : '▸'} Unlinked mentions</button>
        {#if showUnlinked && info.unlinked}<span>{info.unlinked.length}</span>{/if}
      </h3>
      {#if showUnlinked}
        {#if !info.unlinked}
          <p class="empty">{loading ? 'Looking…' : ''}</p>
        {:else}
          {#each info.unlinked as file (file.path)}
            <button class="row file" title={file.path} onclick={event => onOpen(file.path, { newWindow: isNewWindowClick(event), line: file.lines?.[0]?.line })}>
              {displayName(basename(file.path))}<span class="where">{file.path}</span>
            </button>
            {#each file.lines ?? [] as line (line.line)}
              <button class="row line" onclick={event => onOpen(file.path, { newWindow: isNewWindowClick(event), line: line.line })}>{line.text}</button>
            {/each}
          {:else}
            <p class="empty">No other note mentions it.</p>
          {/each}
        {/if}
      {/if}
    {/if}
  </div>
</Section>

<style>
  .scroll { flex: 1; overflow: auto; padding: 2px 0 12px; }
  h3 {
    display: flex; align-items: center; gap: 6px; margin: 10px 10px 2px; font-size: 11px; font-weight: 700;
    letter-spacing: .04em; text-transform: uppercase; color: var(--side-muted);
  }
  h3 span { font-weight: 400; }
  button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
  .toggle { padding: 0; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--side-muted); font-size: 11px; }
  .toggle:hover { color: var(--side-fg); }
  .row { display: block; width: 100%; text-align: left; padding: 3px 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-sizing: border-box; }
  .row:hover { background: var(--side-hover); }
  .file { font-weight: 600; margin-top: 2px; }
  .missing { font-weight: 400; color: var(--side-muted); font-style: italic; }
  .where { display: block; font-weight: 400; font-style: normal; font-size: 11px; color: var(--side-muted); overflow: hidden; text-overflow: ellipsis; }
  .line { padding-left: 18px; color: var(--side-muted); font-size: 12px; }
  .empty { margin: 6px 14px; color: var(--side-muted); }
</style>
