import { parseGithubUrl } from '../shared/github-url.js';
import { buildFrameSrc, refresh } from './frame.js';
import { createBar } from './bar.js';
import { createLoader } from './loader.js';
import { createMissingPanel, missingPathFromUrl, suggestPath } from './missing.js';

const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads';

function h(doc, tag, attrs = {}, text) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

function showForm(doc, app, error) {
  app.replaceChildren();
  doc.documentElement.style.setProperty('--bar-h', '0px');
  const wrap = h(doc, 'main', { class: 'home' });
  wrap.append(h(doc, 'h1', {}, 'Pré-visualizar site do GitHub'));
  wrap.append(h(doc, 'p', {}, 'Cole o link de um repositório com HTML, CSS e JS. Nada é armazenado: o site só existe enquanto esta aba estiver aberta.'));
  if (error) wrap.append(h(doc, 'p', { class: 'error', role: 'alert' }, error));
  const form = h(doc, 'form', { method: 'get', action: '/' });
  form.append(
    h(doc, 'input', { type: 'url', name: 'url', required: '', placeholder: 'https://github.com/usuario/repositorio', 'aria-label': 'Link do GitHub', autofocus: '' }),
    h(doc, 'button', { type: 'submit' }, 'Abrir'),
  );
  wrap.append(form);
  app.append(wrap);
}

function showMessage(doc, app, title, detail) {
  app.replaceChildren();
  const wrap = h(doc, 'main', { class: 'home' });
  wrap.append(h(doc, 'h1', {}, title));
  if (detail) wrap.append(h(doc, 'p', {}, detail));
  wrap.append(h(doc, 'a', { href: '/' }, 'Voltar'));
  app.append(wrap);
}

function showFileList(doc, app, data) {
  app.replaceChildren();
  const wrap = h(doc, 'main', { class: 'home' });
  wrap.append(h(doc, 'h1', {}, `${data.owner}/${data.repo}`));
  wrap.append(h(doc, 'p', {}, 'Não há index.html nesta pasta. Escolha uma página:'));
  const ul = h(doc, 'ul');
  for (const f of data.htmlFiles) {
    const url = `https://github.com/${data.owner}/${data.repo}/blob/${data.ref}/${f}`;
    const li = h(doc, 'li');
    li.append(h(doc, 'a', { href: `/?url=${encodeURIComponent(url)}` }, f));
    ul.append(li);
  }
  wrap.append(ul);
  app.append(wrap);
}

function inputFromLocation(location) {
  const q = new URLSearchParams(location.search).get('url');
  if (q) return q;
  const m = /^\/gh\/(.+)$/.exec(location.pathname || '');
  return m ? 'https://github.com/' + m[1] : '';
}

function limitedState(parsed, fallbackRef) {
  const ref = fallbackRef || 'main';
  const rest = parsed.rest.startsWith(ref) ? parsed.rest.slice(ref.length).replace(/^\//, '') : '';
  let dir = '', file;
  if (parsed.kind === 'blob' || parsed.kind === 'raw') {
    file = rest;
    dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
  } else {
    dir = rest.replace(/\/+$/, '');
    file = dir ? `${dir}/index.html` : 'index.html';
  }
  return { ref, sha: ref, dir, file };
}

export async function start(env) {
  const { document: doc, location, fetch: doFetch, renderOrigin } = env;
  const app = doc.getElementById('app');
  const input = inputFromLocation(location);
  if (!input) return showForm(doc, app);
  const parsed = parseGithubUrl(input);
  if (!parsed) return showForm(doc, app, 'Link inválido. Use https://github.com/usuario/repositorio');

  const { owner, repo } = parsed;
  const loader = createLoader(doc.body);
  loader.activate(1);
  const qs = new URLSearchParams({ owner, repo, kind: parsed.kind, rest: parsed.rest }).toString();
  const fetchResolve = async () => {
    const res = await doFetch(`/api/resolve?${qs}`);
    return res.ok ? res.json() : null;
  };

  let res, data = null, limited = false;
  try {
    res = await doFetch(`/api/resolve?${qs}`);
    data = await res.json();
  } catch {
    res = { ok: false, status: 502 };
    data = { error: 'github_unavailable' };
  }
  if (!res.ok) {
    if (data.error !== 'github_unavailable' && res.status !== 502) loader.remove();
    if (data.error === 'repo_not_found') return showMessage(doc, app, 'Repositório não encontrado ou privado', `${owner}/${repo}`);
    if (data.error === 'ref_not_found') return showMessage(doc, app, 'Branch, tag ou commit não encontrado', parsed.rest);
    if (data.error === 'no_html') return showMessage(doc, app, 'Nenhum arquivo .html encontrado neste repositório', `${owner}/${repo}`);
    if (res.status === 502 || data.error === 'github_unavailable') {
      limited = true;
      data = { owner, repo, ...limitedState(parsed, data.fallbackRef), htmlFiles: [] };
    } else {
      return showMessage(doc, app, 'Erro ao carregar o repositório', 'Tente novamente em instantes.');
    }
  }
  if (!data.file) { loader.remove(); return showFileList(doc, app, data); }
  loader.activate(2);

  const state = { renderOrigin, owner, repo, ref: data.ref, sha: data.sha, dir: data.dir, file: data.file, files: data.files, limited };
  app.replaceChildren();
  const frame = h(doc, 'iframe', { title: `${owner}/${repo}`, sandbox: SANDBOX, referrerpolicy: 'no-referrer' });
  frame.setAttribute('src', buildFrameSrc(renderOrigin, state));
  app.append(frame);
  doc.title = `${owner}/${repo} — Preview`;

  const sha7 = limited ? 'sem commit fixo' : state.sha.slice(0, 7);
  const repoUrl = `https://github.com/${owner}/${repo}/tree/${state.ref}${state.dir ? '/' + state.dir : ''}`;
  const missing = createMissingPanel(app);
  const win = env.window || doc.defaultView;
  const BOOT_TEXT = { start: 'registrando o Service Worker…', activated: 'ativado, recarregando…' };
  let bootSeen = false;
  frame.addEventListener('load', () => {
    if (bootSeen) { bootSeen = false; loader.activate(3); } else loader.finish();
  });
  win.addEventListener('message', (e) => {
    if (e.origin !== renderOrigin || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (d && d.htmlpreview === 'boot') {
      if (d.step === 'error') return loader.finish();
      bootSeen = true;
      return loader.activate(2, BOOT_TEXT[d.step]);
    }
    if (d && d.htmlpreview === 'ready') return loader.finish();
    if (!d || d.htmlpreview !== 'missing' || typeof d.url !== 'string') return;
    const p = missingPathFromUrl(d.url, renderOrigin, state);
    if (p) missing.add(p, suggestPath(p, state.files));
  });

  const bar = createBar(app, {
    repoUrl,
    label: `${owner}/${repo} @ ${state.ref} (${sha7})`,
    openUrl: buildFrameSrc(renderOrigin, state),
    notice: limited ? 'Modo limitado: GitHub indisponível, usando a branch sem commit fixo.' : undefined,
    onRefresh: async () => {
      bar.setStatus('Verificando…');
      try {
        const changed = await refresh(state, frame, fetchResolve);
        if (changed) missing.clear();
        bar.setStatus(changed ? 'Atualizado!' : 'Já está na versão mais recente.');
      } catch {
        bar.setStatus('Falha ao atualizar.');
      }
    },
  });
}
