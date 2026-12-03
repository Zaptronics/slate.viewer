// The change notes page (notes.html). A file, not an inline script: the app's
// Content-Security-Policy runs no inline script (0.61.1).
const host = document.getElementById('host');
const requested = new URLSearchParams(location.search).get('theme');
const theme = requested === 'dark' || requested === 'paper' ? requested : 'light';
document.documentElement.dataset.theme = host.dataset.theme = theme;
// Relative links in a note point at other docs pages.
const base = 'https://metatrash.com/docs/tools/slate-viewer/change-logs/';
const editor = window.SlateMarkdownEditor.mount(host, {
  markdown: '',
  persist: false,
  persistSettings: false,
  workspaceMode: 'preview',
  readOnly: true,
  interactiveTasks: false,
  outlineOpen: false,
  outlinePanel: false,
  theme,
  showReadyToast: false,
});
/** Called by the dialog with a note's Markdown. */
window.slateNotes = {
  async show(markdown) {
    const api = await editor;
    await api.setMarkdown(markdown);
    api.revealLine(0);
  },
};
// Links never navigate this frame: the dialog opens web links in the browser.
host.addEventListener('click', event => {
  const anchor = event.target.closest?.('a, .slate-external-icon');
  if (!anchor) return;
  event.preventDefault();
  event.stopPropagation();
  const href = anchor.dataset.mdUrl ?? anchor.getAttribute('href') ?? '';
  if (!href || href.startsWith('#')) return;
  let url;
  try { url = new URL(href, base).href; } catch { return; }
  if (/^(https?|mailto):/i.test(url)) parent.postMessage({ type: 'slate-notes-link', url }, '*');
}, true);
addEventListener('keydown', event => {
  if (event.key === 'Escape') parent.postMessage({ type: 'slate-notes-escape' }, '*');
});
