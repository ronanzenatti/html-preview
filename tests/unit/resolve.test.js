import { describe, it, expect, vi, afterEach } from 'vitest';
import handler, { resolveRefAndPath } from '../../api/resolve.js';

afterEach(() => vi.unstubAllGlobals());

function mockGithub({ repo = { default_branch: 'main' }, repoStatus = 200, shas = { main: 'abc' }, tree = [] } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = String(url);
    const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
    if (/\/repos\/o\/r$/.test(u)) return json(repo, repoStatus);
    let m = /\/commits\/(.+)$/.exec(u);
    if (m) {
      const ref = decodeURIComponent(m[1]);
      return shas[ref] ? new Response(shas[ref], { status: 200 }) : json({}, 404);
    }
    if (/\/git\/trees\//.test(u)) return json({ tree: tree.map((p) => ({ path: p, type: 'blob' })) });
    return json({}, 404);
  }));
}
const call = (qs) => handler(new Request('https://x.test/api/resolve?' + qs));

describe('resolveRefAndPath', () => {
  const tryRef = async (r) => (r === 'feature/x' ? 'abc' : null);
  it('branch com barra', async () => {
    await expect(resolveRefAndPath('feature/x/site', 'tree', tryRef, 'main'))
      .resolves.toEqual({ ref: 'feature/x', sha: 'abc', path: 'site' });
  });
  it('repo usa branch padrão', async () => {
    const t = async (r) => (r === 'main' ? 'def' : null);
    await expect(resolveRefAndPath('', 'repo', t, 'main'))
      .resolves.toEqual({ ref: 'main', sha: 'def', path: '' });
  });
  it('ref inexistente → null', async () => {
    await expect(resolveRefAndPath('nada/aqui', 'tree', async () => null, 'main')).resolves.toBeNull();
  });
});

describe('handler', () => {
  it('repo inexistente → 404', async () => {
    mockGithub({ repoStatus: 404 });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('repo_not_found');
  });
  it('pasta sem index.html lista os .html', async () => {
    mockGithub({ tree: ['paginas/a.html', 'x.css'] });
    const res = await call('owner=o&repo=r&kind=tree&rest=main/');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sha: 'abc', file: null, htmlFiles: ['paginas/a.html'] });
  });
  it('index.html da raiz', async () => {
    mockGithub({ tree: ['index.html', 'style.css'] });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(await res.json()).toMatchObject({ ref: 'main', dir: '', file: 'index.html' });
  });
  it('devolve a lista de todos os arquivos', async () => {
    mockGithub({ tree: ['index.html', 'img/a.png'] });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect((await res.json()).files).toEqual(['index.html', 'img/a.png']);
  });
  it('Index.html com maiúscula é reconhecido como página inicial', async () => {
    mockGithub({ tree: ['Index.html', 'style.css'] });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(await res.json()).toMatchObject({ file: 'Index.html', dir: '' });
  });
  it('prefere index.html exato quando há variações', async () => {
    mockGithub({ tree: ['INDEX.HTML', 'index.html'] });
    expect((await (await call('owner=o&repo=r&kind=repo&rest=')).json()).file).toBe('index.html');
  });
  it('um único .html na pasta vira a página inicial', async () => {
    mockGithub({ tree: ['principal.html', 'sub/outra.html'] });
    expect((await (await call('owner=o&repo=r&kind=repo&rest=')).json()).file).toBe('principal.html');
  });
  it('vários .html sem index continuam listando', async () => {
    mockGithub({ tree: ['a.html', 'b.html'] });
    expect((await (await call('owner=o&repo=r&kind=repo&rest=')).json()).file).toBeNull();
  });
  it('blob com arquivo específico', async () => {
    mockGithub({ tree: ['a/b.html'] });
    const res = await call('owner=o&repo=r&kind=blob&rest=main/a/b.html');
    expect(await res.json()).toMatchObject({ file: 'a/b.html', dir: 'a' });
  });
  it('sem nenhum html → 404 no_html', async () => {
    mockGithub({ tree: ['x.css'] });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('no_html');
  });
  it('rate limit → 502 com fallbackRef', async () => {
    mockGithub({ repoStatus: 403 });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: 'github_unavailable', fallbackRef: 'main' });
  });
  it('cache-control de sucesso', async () => {
    mockGithub({ tree: ['index.html'] });
    const res = await call('owner=o&repo=r&kind=repo&rest=');
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=30, stale-while-revalidate=60');
  });
  it('parâmetros ausentes → 400', async () => {
    const res = await call('owner=o');
    expect(res.status).toBe(400);
  });
});
