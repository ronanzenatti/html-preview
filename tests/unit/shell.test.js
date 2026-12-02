// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { createBar } from '../../src/shell/bar.js';
import { buildFrameSrc, refresh } from '../../src/shell/frame.js';
import { start } from '../../src/shell/main.js';

const R = 'https://render.test';
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  document.documentElement.removeAttribute('style');
});

describe('createBar', () => {
  const mk = (extra = {}) => createBar(document.body, { repoUrl: 'https://github.com/o/r', label: 'o/r @ main (abc1234)', onRefresh() {}, openUrl: 'https://render.test/x', ...extra });
  it('começa escondida e com botão de toggle', () => {
    const bar = mk();
    expect(bar.isVisible()).toBe(false);
    expect(document.querySelector('[data-bar-toggle]')).not.toBeNull();
    expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('0px');
  });
  it('toggle mostra/esconde e ajusta --bar-h', () => {
    const bar = mk();
    bar.toggle();
    expect(bar.isVisible()).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('44px');
    expect(document.querySelector('[data-bar-toggle]').getAttribute('aria-expanded')).toBe('true');
    bar.toggle();
    expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('0px');
  });
  it('mostra o link do repositório', () => {
    mk();
    expect(document.querySelector('[data-bar] a[href="https://github.com/o/r"]')).not.toBeNull();
  });
  it('notice aparece na barra', () => {
    mk({ notice: 'Modo limitado' });
    expect(document.querySelector('[data-bar]').textContent).toContain('Modo limitado');
  });
});

describe('buildFrameSrc / refresh', () => {
  it('monta a URL da origem RENDER', () => {
    expect(buildFrameSrc(R, { owner: 'o', repo: 'r', sha: 'abc', file: 'a/b.html' })).toBe(`${R}/p/o/r/abc/a/b.html`);
    expect(buildFrameSrc(R, { owner: 'o', repo: 'r', sha: 'abc', file: 'a b.html' })).toBe(`${R}/p/o/r/abc/a%20b.html`);
  });
  const mkState = () => ({ renderOrigin: R, owner: 'o', repo: 'r', sha: 'abc', file: 'index.html' });
  it('troca o src quando o SHA muda', async () => {
    const frame = { src: '' }; const st = mkState();
    const changed = await refresh(st, frame, async () => ({ sha: 'def', file: 'index.html' }));
    expect(changed).toBe(true);
    expect(frame.src).toBe(`${R}/p/o/r/def/index.html`);
    expect(st.sha).toBe('def');
  });
  it('mesmo SHA → não muda', async () => {
    const frame = { src: 'orig' };
    expect(await refresh(mkState(), frame, async () => ({ sha: 'abc', file: 'index.html' }))).toBe(false);
    expect(frame.src).toBe('orig');
  });
});

describe('start', () => {
  const env = (search, fetchImpl, pathname = '/') => ({
    document, location: { search, pathname, origin: 'https://shell.test' }, fetch: fetchImpl, renderOrigin: R,
  });
  const ok = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

  it('sem url mostra o formulário', async () => {
    await start(env('', ok({})));
    expect(document.querySelector('form input[name=url]')).not.toBeNull();
  });
  it('url inválida mostra erro e formulário', async () => {
    await start(env('?url=https://gitlab.com/a/b', ok({})));
    expect(document.body.textContent).toContain('Link inválido');
    expect(document.querySelector('form input[name=url]')).not.toBeNull();
  });
  it('sucesso cria iframe com sandbox e barra escondida', async () => {
    await start(env('?url=https://github.com/o/r', ok({ owner: 'o', repo: 'r', ref: 'main', sha: 'abc1234567', dir: '', file: 'index.html', htmlFiles: ['index.html'] })));
    const f = document.querySelector('iframe');
    expect(f.getAttribute('src')).toBe(`${R}/p/o/r/abc1234567/index.html`);
    expect(f.getAttribute('sandbox')).toContain('allow-scripts');
    expect(document.querySelector('[data-bar]').textContent).toContain('o/r @ main (abc1234)');
    expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('0px');
  });
  it('atalho /gh/o/r funciona', async () => {
    await start(env('', ok({ owner: 'o', repo: 'r', ref: 'main', sha: 'abc', dir: '', file: 'index.html', htmlFiles: [] }), '/gh/o/r'));
    expect(document.querySelector('iframe')).not.toBeNull();
  });
  it('sem index.html lista os html', async () => {
    await start(env('?url=https://github.com/o/r', ok({ owner: 'o', repo: 'r', ref: 'main', sha: 'abc', dir: '', file: null, htmlFiles: ['paginas/a.html'] })));
    expect(document.querySelector('iframe')).toBeNull();
    expect([...document.querySelectorAll('a')].some((a) => a.textContent === 'paginas/a.html' && decodeURIComponent(a.getAttribute('href')).includes('/blob/main/paginas/a.html'))).toBe(true);
  });
  it('repo inexistente', async () => {
    await start(env('?url=https://github.com/o/r', ok({ error: 'repo_not_found' }, 404)));
    expect(document.body.textContent).toContain('Repositório não encontrado ou privado');
  });
  it('GitHub fora → modo limitado com ref', async () => {
    await start(env('?url=https://github.com/o/r/blob/dev/a/b.html', ok({ error: 'github_unavailable', fallbackRef: 'dev' }, 502)));
    expect(document.querySelector('iframe').getAttribute('src')).toBe(`${R}/p/o/r/dev/a/b.html`);
    expect(document.querySelector('[data-bar]').textContent).toContain('Modo limitado');
  });
  it('html malicioso no repo/nome não vira markup', async () => {
    await start(env('?url=https://github.com/o/r', ok({ owner: 'o', repo: 'r', ref: 'main', sha: 'abc', dir: '', file: null, htmlFiles: ['<img src=x onerror=alert(1)>.html'] })));
    expect(document.querySelector('img')).toBeNull();
  });
});
