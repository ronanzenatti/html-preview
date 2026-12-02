const STEPS = [
  'Lendo o link do GitHub',
  'Consultando o GitHub (branch e commit mais recente)',
  'Preparando o ambiente isolado de renderização',
  'Baixando a página e os arquivos do repositório',
];
const STATE_TEXT = { pending: 'pendente', active: 'em andamento', done: 'concluído' };

function el(doc, tag, attrs = {}, text) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

/** Tela de carregamento com as etapas do preview. Nada é persistido. */
export function createLoader(root, { slowAfterMs = 8000, stuckAfterMs = 25000 } = {}) {
  const doc = root.ownerDocument || document;
  const box = el(doc, 'div', { 'data-loader': '', role: 'status', 'aria-live': 'polite' });
  const card = el(doc, 'div', { class: 'loader-card' });
  card.append(el(doc, 'div', { class: 'loader-spinner', 'aria-hidden': 'true' }), el(doc, 'h2', {}, 'Carregando o site…'));

  const items = STEPS.map((label, i) => {
    const li = el(doc, 'li', { 'data-step': String(i), 'data-state': 'pending' });
    const text = el(doc, 'span', { class: 'loader-label' }, label);
    const detail = el(doc, 'span', { class: 'loader-detail' });
    const sr = el(doc, 'span', { class: 'loader-sr' }, ` (${STATE_TEXT.pending})`);
    li.append(text, detail, sr);
    return { li, detail, sr };
  });
  const ol = el(doc, 'ol');
  ol.append(...items.map((i) => i.li));

  const slow = el(doc, 'p', { 'data-loader-slow': '', class: 'loader-slow' }, 'Está demorando mais que o normal… o GitHub ou a rede podem estar lentos.');
  slow.hidden = true;
  const reload = el(doc, 'button', { type: 'button', 'data-loader-reload': '' }, 'Recarregar');
  reload.hidden = true;
  reload.addEventListener('click', () => doc.defaultView.location.reload());
  card.append(ol, slow, reload);
  box.append(card);
  root.append(box);

  const timers = [
    setTimeout(() => { slow.hidden = false; }, slowAfterMs),
    setTimeout(() => { reload.hidden = false; }, stuckAfterMs),
  ];

  function setState(i, s) {
    items[i].li.setAttribute('data-state', s);
    items[i].sr.textContent = ` (${STATE_TEXT[s]})`;
  }
  const api = {
    /** Marca as etapas anteriores como concluídas e a etapa `i` como em andamento. */
    activate(i, detail) {
      for (let k = 0; k < items.length; k++) setState(k, k < i ? 'done' : k === i ? 'active' : 'pending');
      items[i].detail.textContent = detail ? ` — ${detail}` : '';
    },
    remove() {
      timers.forEach(clearTimeout);
      box.remove();
    },
    finish() { api.remove(); },
  };
  return api;
}
