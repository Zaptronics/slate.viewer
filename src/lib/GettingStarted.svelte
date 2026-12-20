<script lang="ts" module>
  export interface GettingStartedResult {
    /** Write the getting started guide and open it. */
    guide: boolean;
    /** The space made in step 2 ("owner/slug"), or null. */
    space: string | null;
  }
</script>

<script lang="ts">
  // Getting started (0.103.0): what a new account sees on the website the first time it signs in.
  // A new account has no username, and without one no space of its own, so step 1 asks for one:
  // it shows where the name appears in addresses, checks each name as it is typed (Metatrash
  // 0.149.0) and offers free ones close to a name that can't be had. Its checkbox (on unless
  // unticked) adds the getting started guide. Step 2 makes the first space. Then the app writes the
  // guide and opens it (onFinish), or opens the new space. Next is the way on; the small Skip link
  // leaves a step out. It comes back from #getting-started (the command palette's Getting Started).
  import { onMount } from 'svelte';
  import { account, browserZone, type Account } from './siteAccount';
  import { brand } from '$edition';
  import Confetti from './Confetti.svelte';

  interface Props {
    /** The account's username, '' when it has none yet. */
    username: string;
    /** The account chose its username here. */
    onUsername: (name: string) => void;
    /** The wizard is done: the app writes the guide and opens what comes next. */
    onFinish: (result: GettingStartedResult) => Promise<void>;
    onClose: () => void;
    /** Off to start the free trial (0.107.0): the app brings them back here afterwards, where they were. */
    onOffer?: (guide: boolean) => void;
    /** Back from starting the trial (0.107.0): the guide box as they left it. */
    resumeGuide?: boolean | null;
  }

  let { username, onUsername, onFinish, onClose, onOffer, resumeGuide = null }: Props = $props();

  type Step = 'loading' | 'welcome' | 'username' | 'space' | 'finishing';
  let step = $state<Step>('loading');
  /** Step 1 was shown, so step 2 is "2 of 2". */
  let askedName = $state(false);
  let name = $state('');
  let check = $state<{ available: boolean; message?: string; suggestions?: string[]; unchecked?: boolean } | null>(null);
  // svelte-ignore state_referenced_locally
  let guide = $state(resumeGuide ?? true);
  let error = $state('');
  let busy = $state(false);
  let spaceName = $state('');
  let acct = $state<Account | null>(null);
  let field = $state<HTMLInputElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asked = 0;

  const words = brand.gettingStarted ?? {};
  const usernameWhy = words.usernameWhy ?? 'You need one before you can make a space.';
  const guideBox = words.guideBox ?? 'Include a getting started guide';
  const welcomeTitle = words.welcomeTitle ?? `Welcome to ${brand.name}!`;
  const welcomeText = words.welcomeText ?? ["We're really glad you're here.", 'Let\'s set you up. It takes about a minute: choose your username, then make your first space.'];
  const spaceWhy = words.spaceWhy ?? 'A space holds notes, files and forms. Invite people to it and you work on them together; you choose what each of them can do.';
  const site = typeof location === 'undefined' ? '' : location.host;

  const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
  const typedName = $derived(name.trim().toLowerCase());
  const shownName = $derived(typedName || 'your-name');

  onMount(() => {
    void (async () => {
      if (username) { await toSpace(); return; }
      try {
        const state = await account.usernameState();
        if (state.username) { onUsername(state.username); await toSpace(); return; }
        name = state.suggestion ?? '';
        if (name) void runCheck();
      } catch (e) {
        error = message(e);
      }
      askedName = true;
      // A new account starts with a welcome (0.104.0), then the username.
      step = 'welcome';
    })();
    return () => clearTimeout(timer);
  });

  function toUsername() {
    step = 'username';
    queueMicrotask(() => field?.select());
  }

  function typed() {
    check = null;
    clearTimeout(timer);
    timer = setTimeout(() => void runCheck(), 500);
  }

  async function runCheck() {
    const wanted = typedName;
    if (!wanted) { check = null; return; }
    const id = ++asked;
    try {
      const answer = await account.checkUsername(wanted);
      if (id === asked) check = answer;
    } catch (e) {
      // Too many lookups (the server allows 30 in 10 minutes), or the site can't be reached: Next still asks.
      if (id === asked) check = { available: true, message: message(e), unchecked: true };
    }
  }

  function useSuggestion(suggestion: string) {
    name = suggestion;
    check = { available: true };
    field?.focus();
  }

  async function chooseName(event: SubmitEvent) {
    event.preventDefault();
    if (!typedName || busy || check?.available === false) return;
    busy = true;
    error = '';
    try {
      await account.post('/username', { username: typedName });
      onUsername(typedName);
      await toSpace();
    } catch (e) {
      error = message(e);
      void runCheck();
    } finally {
      busy = false;
    }
  }

  async function toSpace() {
    error = '';
    // Reading the account also makes the Private space at once on sites that have them.
    try { acct = await account.get(); } catch { acct = null; }
    step = 'space';
  }

  async function makeSpace(event: SubmitEvent) {
    event.preventDefault();
    if (!spaceName.trim() || busy) return;
    busy = true;
    error = '';
    try {
      const done = await account.post('/spaces', { name: spaceName.trim(), timezone: browserZone() });
      await finish(typeof done.space === 'string' ? done.space : null);
    } catch (e) {
      error = message(e);
    } finally {
      busy = false;
    }
  }

  async function finish(space: string | null) {
    if (!guide && !space) { onClose(); return; }
    step = 'finishing';
    error = '';
    try {
      await onFinish({ guide, space });
      onClose();
    } catch (e) {
      error = message(e);
      step = 'space';
    }
  }

  function go(href: string) {
    onOffer?.(guide);
    onClose();
    location.href = href;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !busy && step !== 'finishing') onClose();
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="backdrop" role="presentation">
  <div class="panel" role="dialog" aria-modal="true" aria-labelledby="getting-started-title">
    {#if step === 'loading'}
      <p class="muted">Getting things ready…</p>
    {:else if step === 'welcome'}
      <Confetti />
      <div class="welcome">
        <div class="popper" aria-hidden="true">🎉</div>
        <h2 id="getting-started-title">{welcomeTitle}</h2>
        {#each welcomeText as line, i (i)}<p class:lead={i === 0}>{line}</p>{/each}
      </div>
      <div class="buttons">
        <button type="button" class="link skip" onclick={onClose}>Skip for now</button>
        <span class="grow"></span>
        <!-- svelte-ignore a11y_autofocus -->
        <button type="button" class="primary" autofocus onclick={toUsername}>Next</button>
      </div>
    {:else if step === 'username'}
      <p class="step">Step 1 of 2</p>
      <h2 id="getting-started-title">Welcome to {brand.name}</h2>
      <p>First, choose your username. It's <strong>public</strong>: it's part of the address of every space you make, and the people you work with see it.</p>
      <div class="address" aria-label="How your username appears in addresses">
        <span class="host">{site}/spaces/</span><span class="you" class:placeholder={!typedName}>{shownName}</span><span class="host">/my-space</span>
      </div>
      <p class="muted">{usernameWhy}</p>
      <form onsubmit={chooseName}>
        <label for="getting-started-name">Username</label>
        <input id="getting-started-name" bind:this={field} bind:value={name} oninput={typed} maxlength="32"
          autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="getting-started-check" />
        <div id="getting-started-check" class="check" role="status" aria-live="polite">
          {#if !typedName}
            Letters and numbers, with single hyphens between them.
          {:else if check?.unchecked}
            {check.message}
          {:else if check?.available}
            <span class="ok">✓ {typedName} is available.</span>
          {:else if check}
            <span class="bad">{check.message}</span>
            {#if check.suggestions?.length}
              <span class="try">Try
                {#each check.suggestions as suggestion (suggestion)}
                  <button type="button" class="chip" onclick={() => useSuggestion(suggestion)}>{suggestion}</button>
                {/each}
              </span>
            {/if}
          {:else}
            Checking…
          {/if}
        </div>
        <p class="muted">You can't change your username later, so pick one you're happy to keep.</p>
        <label class="box"><input type="checkbox" bind:checked={guide} /> {guideBox}</label>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <div class="buttons">
          <button type="button" class="link skip" onclick={onClose}>Skip for now</button>
          <span class="grow"></span>
          <button type="submit" class="primary" disabled={busy || !typedName || check?.available === false}>{busy ? 'Saving…' : 'Next'}</button>
        </div>
      </form>
    {:else if step === 'space'}
      {@const offer = !!acct && !acct.canCreate && (!!brand.spaceOffer || !!acct.createNeeds)}
      {#if askedName}<p class="step">Step 2 of 2</p>{/if}
      <!-- Without a plan the step offers the trial (0.107.0, Dave): it says so from its heading down,
           rather than "Create your first space" over a page with nowhere to make one. -->
      <h2 id="getting-started-title">{offer && brand.spaceOffer ? brand.spaceOffer.heading : 'Create your first space'}</h2>
      <p>{spaceWhy}</p>
      {#if offer && acct}
        {#if brand.spaceOffer}
          <p>{brand.spaceOffer.text}</p>
          <p class="muted">Once it has started you come straight back here to name your first space.</p>
        {:else}
          <p>{acct.createNeeds}</p>
        {/if}
        {#if !askedName}<label class="box"><input type="checkbox" bind:checked={guide} /> {guideBox}</label>{/if}
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <div class="buttons">
          <button type="button" class="link skip" disabled={busy} onclick={() => void finish(null)}>Skip this step</button>
          <span class="grow"></span>
          {#if brand.spaceOffer}<button type="button" class="primary" onclick={() => go(brand.spaceOffer!.href)}>{brand.spaceOffer.button}</button>{/if}
        </div>
      {:else}
        <form onsubmit={makeSpace}>
          <label for="getting-started-space">Space name</label>
          <!-- svelte-ignore a11y_autofocus -->
          <input id="getting-started-space" bind:value={spaceName} maxlength="80" placeholder="Team notes" autofocus />
          <p class="muted">Its address is made from the name and stays the same if you rename it.</p>
          {#if !askedName}<label class="box"><input type="checkbox" bind:checked={guide} /> {guideBox}</label>{/if}
          {#if error}<p class="error" role="alert">{error}</p>{/if}
          <div class="buttons">
            <button type="button" class="link skip" disabled={busy} onclick={() => void finish(null)}>Skip this step</button>
            <span class="grow"></span>
            <button type="submit" class="primary" disabled={busy || !spaceName.trim()}>{busy ? 'Creating it…' : 'Next'}</button>
          </div>
        </form>
      {/if}
    {:else}
      <h2 id="getting-started-title">Getting your space ready…</h2>
      <p class="muted">{guide ? 'Writing your getting started guide.' : 'Opening your new space.'}</p>
    {/if}
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 2500; background: rgb(0 0 0 / .32); display: grid; place-items: start center; }
  .panel {
    width: min(520px, calc(100% - 32px)); margin-top: 72px; padding: 20px 22px 18px; box-sizing: border-box;
    background: var(--side-input); color: var(--side-fg);
    border: 1px solid var(--side-border); border-radius: 12px; box-shadow: 0 16px 50px rgb(0 0 0 / .28);
    font: 14px/1.5 Inter, "Segoe UI", system-ui, sans-serif;
  }
  h2 { margin: 0 0 10px; font-size: 19px; }
  p { margin: 0 0 10px; }
  .welcome { text-align: center; padding: 6px 4px 4px; }
  .welcome h2 { font-size: 24px; margin-bottom: 12px; }
  .welcome .lead { font-size: 16px; }
  .popper { font-size: 44px; line-height: 1; margin-bottom: 8px; }
  .step { margin-bottom: 4px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--side-muted); }
  .muted { color: var(--side-muted); font-size: 13px; }
  .error { color: #c0392b; }
  .address {
    margin: 0 0 10px; padding: 8px 10px; border-radius: 6px; background: var(--side-hover);
    font: 13px/1.4 ui-monospace, "Cascadia Mono", Consolas, monospace; overflow-wrap: anywhere;
  }
  .address .host { color: var(--side-muted); }
  .address .you { font-weight: 700; color: var(--side-accent); }
  .address .you.placeholder { font-weight: 400; font-style: italic; }
  label { display: block; margin: 2px 0 4px; font-weight: 600; font-size: 13px; }
  label.box { display: flex; gap: 8px; align-items: center; margin: 4px 0 6px; font-weight: 400; font-size: 14px; cursor: pointer; }
  label.box input { width: auto; margin: 0; }
  input {
    box-sizing: border-box; width: 100%; margin: 0 0 6px; padding: 8px 10px; font: inherit; color: inherit;
    background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; outline: none;
  }
  input:focus { border-color: var(--side-accent); }
  .check { min-height: 1.5em; margin: 0 0 8px; font-size: 13px; color: var(--side-muted); }
  .ok { color: #1e8449; }
  .bad { color: #c0392b; }
  .try { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 6px; }
  .chip {
    padding: 2px 10px; font: inherit; font-size: 13px; color: inherit; cursor: pointer;
    background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 999px;
  }
  .chip:hover, .chip:focus-visible { border-color: var(--side-accent); background: var(--side-hover); }
  .buttons { display: flex; gap: 8px; align-items: center; margin-top: 10px; }
  .grow { flex: 1; }
  .buttons button:not(.link) {
    padding: 8px 18px; font: inherit; font-weight: 600; color: inherit; background: var(--side-bg);
    border: 1px solid var(--side-border); border-radius: 6px; cursor: pointer;
  }
  .buttons button.primary { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  :global([data-theme="dark"]) .buttons button.primary { color: #1d1a22; }
  .buttons button:disabled { opacity: .5; cursor: default; }
  .link { padding: 0; font: inherit; color: var(--side-accent); background: none; border: 0; text-decoration: underline; cursor: pointer; }
  .link.skip { font-size: 13px; color: var(--side-muted); }
</style>
