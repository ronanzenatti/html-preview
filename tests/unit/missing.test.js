// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { injectReporter, REPORTER_MARK } from '../../src/render/inject.js';
import { missingPathFromUrl, suggestPath } from '../../src/shell/missing.js';
import { start } from '../../src/shell/main.js';

describe('injectReporter', () => {
  it('insere logo após <head> e mantém o doctype primeiro', () => {
    const out = injectReporter('<!DOCTYPE html><html><head><title>x</title></head><body></body></html>');
    expect(out.startsWith('<!DOCTYPE html><html><head><script')).toBe(true);
    expect(out).toContain(REPORTER_MARK);
  });
  it('sem <head> insere após <html>', () => {
    expect(injectReporter('<html><body>a</body></html>')).toMatch(/^<html><script/);
  });
  it('sem head nem html insere depois do doctype', () => {
    expect(injectReporter('<!doctype html><p>oi')).toMatch(/^<!doctype html><script/i);
  });
  it('fragmento puro recebe o script no início', () => {
    expect(injectReporter('<p>oi</p>')).toMatch(/^<script/);
  });
  it('não injeta duas vezes', () => {
    const once = injectReporter('<head></head>');
    expect(injectReporter(once)).toBe(once);
  });
});

describe('missingPathFromUrl', () => {
  const R = 'https://render.test';
  it('extrai o caminho relativo ao repo', () => {
    expect(missingPathFromUrl(`${R}/p/o/r/abc/css/style.css`, R, { owner: 'o', repo: 'r', sha: 'abc' })).toBe('css/style.css');
    expect(missingPathFromUrl(`${R}/p/o/r/abc/a%20b.png?x=1#h`, R, { owner: 'o', repo: 'r', sha: 'abc' })).toBe('a b.png');
  });
  it('ignora URLs externas ou de outro repo', () => {
    expect(missingPathFromUrl('https://fonts.googleapis.com/css', R, { owner: 'o', repo: 'r', sha: 'abc' })).toBeNull();
    expect(missingPathFromUrl(`${R}/p/x/y/abc/a.css`, R, { owner: 'o', repo: 'r', sha: 'abc' })).toBeNull();
  });
});

describe('suggestPath', () => {
  const files = ['index.html', 'style.css', 'img/Logo.png', 'pão caseirinho.jpg'];
  it('mesmo nome em outra pasta', () => { expect(suggestPath('css/style.css', files)).toBe('style.css'); });
  it('ignora maiúsculas', () => { expect(suggestPath('img/logo.png', files)).toBe('img/Logo.png'); });
  it('sem candidato → null', () => { expect(suggestPath('x/nada.js', files)).toBeNull(); });
  it('sem lista → null', () => { expect(suggestPath('a.css', undefined)).toBeNull(); });
});

describe('aviso de arquivos não encontrados', () => {
  const R = 'https://render.test';
  beforeEach(() => { document.body.innerHTML = '<div id="app"></div>'; });
  const data = { owner: 'o', repo: 'r', ref: 'main', sha: 'abc1234', dir: '', file: 'index.html', htmlFiles: ['index.html'], files: ['index.html', 'style.css'] };
  const env = () => ({ document, window, location: { search: '?url=https://github.com/o/r', pathname: '/' }, renderOrigin: R,
    fetch: async () => new Response(JSON.stringify(data)) });

  function post(frame, payload, origin = R, source = frame.contentWindow) {
    window.dispatchEvent(new MessageEvent('message', { data: payload, origin, source }));
  }
  it('mostra o arquivo e a sugestão', async () => {
    await start(env());
    const frame = document.querySelector('iframe');
    post(frame, { htmlpreview: 'missing', url: `${R}/p/o/r/abc1234/css/style.css` });
    const box = document.querySelector('[data-missing]');
    expect(box.textContent).toContain('css/style.css');
    expect(box.textContent).toContain('style.css');
    expect(box.textContent).toContain('Você quis dizer');
  });
  it('deduplica e ignora origem errada', async () => {
    await start(env());
    const frame = document.querySelector('iframe');
    const u = `${R}/p/o/r/abc1234/css/style.css`;
    post(frame, { htmlpreview: 'missing', url: u }); post(frame, { htmlpreview: 'missing', url: u });
    post(frame, { htmlpreview: 'missing', url: `${R}/p/o/r/abc1234/outro.png` }, 'https://evil.test');
    expect(document.querySelectorAll('[data-missing] li').length).toBe(1);
  });
  it('mensagem malformada não quebra', async () => {
    await start(env());
    const frame = document.querySelector('iframe');
    post(frame, null); post(frame, 'x'); post(frame, { htmlpreview: 'missing', url: 42 });
    expect(document.querySelector('[data-missing]')).toBeNull();
  });
  it('nome do arquivo com html não vira markup', async () => {
    await start(env());
    const frame = document.querySelector('iframe');
    post(frame, { htmlpreview: 'missing', url: `${R}/p/o/r/abc1234/%3Cimg%20src=x%20onerror=alert(1)%3E.png` });
    expect(document.querySelector('[data-missing] img')).toBeNull();
    expect(document.querySelector('[data-missing]')).not.toBeNull();
  });
});
