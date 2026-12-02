import { describe, it, expect, vi, afterEach } from 'vitest';
import { mapRequest, upstreamUrls } from '../../src/render/map.js';
import { serveFile } from '../../src/render/serve.js';

const R = 'https://render.test';
afterEach(() => vi.unstubAllGlobals());

describe('mapRequest', () => {
  it('rota /p/', () => {
    expect(mapRequest(`${R}/p/o/r/abc/css/a.css`, null, R)).toEqual({ owner: 'o', repo: 'r', sha: 'abc', path: 'css/a.css' });
  });
  it('pasta vira index.html', () => {
    expect(mapRequest(`${R}/p/o/r/abc/site/`, null, R)).toMatchObject({ path: 'site/index.html' });
    expect(mapRequest(`${R}/p/o/r/abc`, null, R)).toMatchObject({ path: 'index.html' });
  });
  it('decodifica %20', () => {
    expect(mapRequest(`${R}/p/o/r/abc/a%20b.png`, null, R)).toMatchObject({ path: 'a b.png' });
  });
  it('caminho absoluto usa a URL do cliente', () => {
    expect(mapRequest(`${R}/style.css`, `${R}/p/o/r/abc/index.html`, R)).toEqual({ owner: 'o', repo: 'r', sha: 'abc', path: 'style.css' });
    expect(mapRequest(`${R}/dados/x.json?v=1`, `${R}/p/o/r/abc/site/`, R)).toMatchObject({ path: 'dados/x.json' });
  });
  it('não intercepta o que não é do repo', () => {
    expect(mapRequest(`${R}/sw.js`, null, R)).toBeNull();
    expect(mapRequest(`${R}/sw.js`, `${R}/p/o/r/abc/`, R)).toBeNull();
    expect(mapRequest('https://fonts.googleapis.com/css2?family=X', `${R}/p/o/r/abc/`, R)).toBeNull();
    expect(mapRequest(`${R}/x.css`, null, R)).toBeNull();
  });
});

describe('upstreamUrls', () => {
  it('jsdelivr primeiro, raw depois', () => {
    expect(upstreamUrls({ owner: 'o', repo: 'r', sha: 'abc', path: 'a b.png' })).toEqual([
      'https://cdn.jsdelivr.net/gh/o/r@abc/a%20b.png',
      'https://raw.githubusercontent.com/o/r/abc/a%20b.png']);
  });
});

describe('serveFile', () => {
  const info = { owner: 'o', repo: 'r', sha: 'abc', path: 'style.css' };
  it('corrige o content-type', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('body{}', { headers: { 'Content-Type': 'text/plain' } })));
    const res = await serveFile(info, 'https://render.test/p/o/r/abc/style.css');
    expect(res.headers.get('Content-Type')).toBe('text/css; charset=utf-8');
    expect(await res.text()).toBe('body{}');
  });
  it('cai para raw quando jsdelivr falha', async () => {
    const f = vi.fn(async (u) => (String(u).includes('jsdelivr') ? new Response('', { status: 500 }) : new Response('ok')));
    vi.stubGlobal('fetch', f);
    const res = await serveFile(info, 'https://render.test/p/o/r/abc/style.css');
    expect(await res.text()).toBe('ok');
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('404 em ambos → página de erro 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const res = await serveFile(info, 'https://render.test/p/o/r/abc/style.css');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('style.css');
  });
  it('pasta sem barra final redireciona para barra final', async () => {
    const f = vi.fn(async (u) => (String(u).endsWith('/site/index.html') ? new Response('<h1>x') : new Response('', { status: 404 })));
    vi.stubGlobal('fetch', f);
    const res = await serveFile({ ...info, path: 'site' }, 'https://render.test/p/o/r/abc/site');
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://render.test/p/o/r/abc/site/');
  });
  it('escapa html no nome do arquivo no 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const res = await serveFile({ ...info, path: '<img onerror=x>.png' }, 'https://render.test/p/o/r/abc/x');
    expect(await res.text()).not.toContain('<img onerror');
  });
});
