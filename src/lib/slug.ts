// The old automatic note names (0.86.0: moved here from space.ts so wiki.ts needs nothing that
// talks to a backend, and its tests run in Node).

/** Find older notes created under the previous automatic slug naming rule. */
export function legacySpaceSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|-+$/g, '');
  return slug || 'note';
}
