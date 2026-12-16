// Applies the saved theme before anything paints (App.svelte keeps it up to date after).
// A file, not an inline script: the app's Content-Security-Policy runs no inline script (0.61.1).
try {
  let pref = localStorage.getItem('slate-viewer.theme');
  // Your own theme (0.99.0) starts from Light, Dark or Paper: that one paints first.
  if (pref === 'custom') pref = (JSON.parse(localStorage.getItem('slate-viewer.custom-theme') || '{}') || {}).base;
  const dark = pref === 'dark' || (pref !== 'light' && pref !== 'paper' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = pref === 'paper' ? 'paper' : dark ? 'dark' : 'light';
} catch {}
