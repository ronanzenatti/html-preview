export const config = { runtime: 'edge' };

const API = 'https://api.github.com';
const SUCCESS_CACHE = 'public, s-maxage=30, stale-while-revalidate=60';

class GithubDown extends Error {}

/**
 * `rest` traz ref + caminho juntos (ex.: "feature/x/site"). Testa prefixos do
 * mais curto para o mais longo até achar um ref que exista.
 */
export async function resolveRefAndPath(rest, kind, tryRef, defaultBranch) {
  if (kind === 'repo' || !rest) {
    const sha = await tryRef(defaultBranch);
    return sha ? { ref: defaultBranch, sha, path: '' } : null;
  }
  const segs = rest.split('/').filter(Boolean);
  for (let i = 1; i <= segs.length; i++) {
    const ref = segs.slice(0, i).join('/');
    const sha = await tryRef(ref);
    if (sha) return { ref, sha, path: segs.slice(i).join('/') };
  }
  return null;
}

/**
 * Página inicial de uma pasta: `index.html` exato; senão `index.html`/`index.htm`
 * em qualquer caixa (Windows não diferencia, o GitHub sim); senão o único .html da pasta.
 */
export function pickIndex(htmlFiles, dir) {
  const prefix = dir ? `${dir}/` : '';
  const inDir = htmlFiles.filter((f) => f.startsWith(prefix) && !f.slice(prefix.length).includes('/'));
  const name = (f) => f.slice(prefix.length);
  return inDir.find((f) => name(f) === 'index.html')
    || inDir.find((f) => /^index\.html?$/i.test(name(f)))
    || (inDir.length === 1 ? inDir[0] : null);
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

async function gh(path, accept = 'application/vnd.github+json') {
  const headers = { Accept: accept, 'User-Agent': 'github-html-preview' };
  const token = typeof process !== 'undefined' && process.env && process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try { res = await fetch(API + path, { headers }); } catch { throw new GithubDown(); }
  if (res.status === 403 || res.status === 429 || res.status >= 500) throw new GithubDown();
  return res;
}

export default async function handler(request) {
  const q = new URL(request.url).searchParams;
  const owner = q.get('owner'), repo = q.get('repo');
  const kind = q.get('kind') || 'repo';
  const rest = q.get('rest') || '';
  if (!owner || !repo) return json({ error: 'bad_request' }, 400);

  const o = encodeURIComponent(owner), r = encodeURIComponent(repo);
  try {
    const repoRes = await gh(`/repos/${o}/${r}`);
    if (repoRes.status === 404) return json({ error: 'repo_not_found' }, 404);
    const { default_branch: defaultBranch } = await repoRes.json();

    const tryRef = async (ref) => {
      const res = await gh(`/repos/${o}/${r}/commits/${encodeURIComponent(ref)}`, 'application/vnd.github.sha');
      return res.ok ? (await res.text()).trim() : null;
    };
    const found = await resolveRefAndPath(rest, kind, tryRef, defaultBranch);
    if (!found) return json({ error: 'ref_not_found' }, 404);

    const treeRes = await gh(`/repos/${o}/${r}/git/trees/${found.sha}?recursive=1`);
    if (!treeRes.ok) return json({ error: 'repo_not_found' }, 404);
    const { tree } = await treeRes.json();
    const htmlFiles = tree.filter((t) => t.type === 'blob' && /\.html?$/i.test(t.path)).map((t) => t.path);

    let dir, file = null;
    if (kind === 'blob' || kind === 'raw') {
      file = found.path;
      dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
    } else {
      dir = found.path.replace(/\/+$/, '');
      file = pickIndex(htmlFiles, dir);
    }
    if (!file && !htmlFiles.length) return json({ error: 'no_html' }, 404);

    const files = tree.filter((t) => t.type === 'blob').map((t) => t.path).slice(0, 5000);
    return json({ owner, repo, ref: found.ref, sha: found.sha, dir, file, htmlFiles, files }, 200, { 'Cache-Control': SUCCESS_CACHE });
  } catch (e) {
    if (!(e instanceof GithubDown)) throw e;
    const fallbackRef = kind !== 'repo' && rest ? rest.split('/')[0] : 'main';
    return json({ error: 'github_unavailable', fallbackRef }, 502);
  }
}
