/** Interpreta links do GitHub aceitos pela ferramenta. */
export function parseGithubUrl(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (host === 'github.com') {
    if (parts.length < 2) return null;
    const [owner, repoRaw, mode, ...rest] = parts;
    const repo = repoRaw.replace(/\.git$/, '');
    if (!repo) return null;
    if ((mode === 'tree' || mode === 'blob') && rest.length) {
      return { owner, repo, kind: mode, rest: rest.join('/') };
    }
    return { owner, repo, kind: 'repo', rest: '' };
  }
  if (host === 'raw.githubusercontent.com') {
    if (parts.length < 4) return null;
    const [owner, repo, ...rest] = parts;
    return { owner, repo, kind: 'raw', rest: rest.join('/') };
  }
  return null;
}
