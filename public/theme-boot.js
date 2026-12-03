// Applies the saved theme before anything paints (App.svelte keeps it up to date after).
// A file, not an inline script: the app's Content-Security-Policy runs no inline script (0.61.1).
try {
  const pref = localStorage.getItem('slate-viewer.theme');
  const dark = pref === 'dark' || (pref !== 'light' && pref !== 'paper' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = pref === 'paper' ? 'paper' : dark ? 'dark' : 'light';
} catch {}
