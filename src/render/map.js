const RESERVED = new Set(['/sw.js', '/boot.html']);

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

function fromPreviewPath(pathname) {
  const m = /^\/p\/([^/]+)\/([^/]+)\/([^/]+)(?:\/(.*))?$/.exec(pathname);
  if (!m) return null;
  let path = safeDecode(m[4] || '');
  if (path === '' || path.endsWith('/')) path += 'index.html';
  return { owner: safeDecode(m[1]), repo: safeDecode(m[2]), sha: safeDecode(m[3]), path };
}

/** Decide se um pedido da origem RENDER deve ser servido a partir do repositório. */
export function mapRequest(requestUrl, clientUrl, renderOrigin) {
  let u;
  try { u = new URL(requestUrl); } catch { return null; }
  if (u.origin !== renderOrigin) return null;
  if (u.pathname.startsWith('/p/')) return fromPreviewPath(u.pathname);
  if (RESERVED.has(u.pathname) || !clientUrl) return null;
  let c;
  try { c = new URL(clientUrl); } catch { return null; }
  if (c.origin !== renderOrigin) return null;
  const base = fromPreviewPath(c.pathname);
  if (!base) return null;
  let path = safeDecode(u.pathname.slice(1));
  if (path === '' || path.endsWith('/')) path += 'index.html';
  return { owner: base.owner, repo: base.repo, sha: base.sha, path };
}

const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

export function upstreamUrls({ owner, repo, sha, path }) {
  const p = enc(path);
  return [
    `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${sha}/${p}`,
    `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${p}`,
  ];
}
