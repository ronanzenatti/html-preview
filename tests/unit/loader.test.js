// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createLoader } from '../../src/shell/loader.js';
import { start } from '../../src/shell/main.js';

const state = (i) => document.querySelector(`[data-loader] [data-step="${i}"]`).getAttribute('data-state');

describe('createLoader', () => {
  beforeEach(() => { document.body.innerHTML = ''; vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('mostra mensagem e as 4 etapas, todas pendentes', () => {
    createLoader(document.body);
    const box = document.querySelector('[data-loader]');
    expect(box.getAttribute('role')).toBe('status');
    expect(box.textContent).toContain('Carregando');
    expect(box.querySelectorAll('[data-step]').length).toBe(4);
    expect(state(0)).toBe('pending');
  });
  it('activate marca as anteriores como concluídas', () => {
    const l = createLoader(document.body);
    l.activate(2);
    expect([state(0), state(1), state(2), state(3)]).toEqual(['done', 'done', 'active', 'pending']);
  });
  it('detalhe aparece na etapa ativa', () => {
    const l = createLoader(document.body);
    l.activate(2, 'Registrando…');
    expect(document.querySelector('[data-step="2"]').textContent).toContain('Registrando…');
  });
  it('finish conclui tudo e remove o loader', () => {
    const l = createLoader(document.body);
    l.activate(3); l.finish();
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('remove é idempotente e cancela os timers', () => {
    const l = createLoader(document.body);
    l.remove(); l.remove(); vi.advanceTimersByTime(60_000);
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('aviso de demora e botão recarregar aparecem com o tempo', () => {
    createLoader(document.body, { slowAfterMs: 1000, stuckAfterMs: 3000 });
    const slow = document.querySelector('[data-loader-slow]');
    expect(slow.hidden).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(slow.hidden).toBe(false);
    expect(slow.textContent).toContain('demorando');
    expect(document.querySelector('[data-loader-reload]').hidden).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(document.querySelector('[data-loader-reload]').hidden).toBe(false);
  });
});

describe('loader no fluxo principal', () => {
  const R = 'https://render.test';
  beforeEach(() => { document.body.innerHTML = '<div id="app"></div>'; });
  const data = { owner: 'o', repo: 'r', ref: 'main', sha: 'abc1234', dir: '', file: 'index.html', htmlFiles: ['index.html'], files: [] };
  const env = (fetchImpl) => ({ document, window, location: { search: '?url=https://github.com/o/r', pathname: '/' }, renderOrigin: R, fetch: fetchImpl });
  const ok = async () => new Response(JSON.stringify(data));
  const post = (frame, payload) => window.dispatchEvent(new MessageEvent('message', { data: payload, origin: R, source: frame.contentWindow }));

  it('aparece enquanto consulta o GitHub (etapa 2 ativa)', async () => {
    let release; const gate = new Promise((r) => { release = r; });
    const p = start(env(async () => { await gate; return ok(); }));
    await Promise.resolve();
    expect(document.querySelector('[data-loader]')).not.toBeNull();
    expect(state(1)).toBe('active');
    release(); await p;
  });
  it('depois da API, prepara o ambiente e só termina quando a página avisa ready', async () => {
    await start(env(ok));
    expect(state(2)).toBe('active');
    post(document.querySelector('iframe'), { htmlpreview: 'ready' });
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('mensagem de boot mostra o detalhe; load do boot avança para o download', async () => {
    await start(env(ok));
    const frame = document.querySelector('iframe');
    post(frame, { htmlpreview: 'boot', step: 'start' });
    expect(document.querySelector('[data-step="2"]').textContent).toContain('Service Worker');
    frame.dispatchEvent(new Event('load'));           // carregou a página de boot
    expect(state(3)).toBe('active');
    frame.dispatchEvent(new Event('load'));           // carregou a página real
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('load sem boot (SW já ativo) conclui', async () => {
    await start(env(ok));
    document.querySelector('iframe').dispatchEvent(new Event('load'));
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('erro de boot revela a página do iframe', async () => {
    await start(env(ok));
    post(document.querySelector('iframe'), { htmlpreview: 'boot', step: 'error' });
    expect(document.querySelector('[data-loader]')).toBeNull();
  });
  it('repositório inexistente remove o loader', async () => {
    await start(env(async () => new Response(JSON.stringify({ error: 'repo_not_found' }), { status: 404 })));
    expect(document.querySelector('[data-loader]')).toBeNull();
    expect(document.body.textContent).toContain('Repositório não encontrado');
  });
  it('mensagens de origem errada são ignoradas', async () => {
    await start(env(ok));
    const frame = document.querySelector('iframe');
    window.dispatchEvent(new MessageEvent('message', { data: { htmlpreview: 'ready' }, origin: 'https://evil.test', source: frame.contentWindow }));
    expect(document.querySelector('[data-loader]')).not.toBeNull();
  });
});
