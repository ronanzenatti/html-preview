const BAR_H = '44px';

function el(doc, tag, attrs = {}, text) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

/** Barra superior recolhível. Começa escondida; o botão `[data-bar-toggle]` a alterna. */
export function createBar(root, { repoUrl, label, onRefresh, openUrl, notice }) {
  const doc = root.ownerDocument || document;
  const html = doc.documentElement;
  let visible = false;

  const bar = el(doc, 'div', { 'data-bar': '', role: 'region', 'aria-label': 'Repositório' });
  const link = el(doc, 'a', { href: repoUrl, target: '_blank', rel: 'noopener noreferrer', class: 'bar-repo' }, label);
  bar.append(link);
  if (notice) bar.append(el(doc, 'span', { class: 'bar-notice' }, notice));
  const status = el(doc, 'span', { class: 'bar-status', 'aria-live': 'polite' });
  const refreshBtn = el(doc, 'button', { type: 'button' }, 'Atualizar');
  const open = el(doc, 'a', { href: openUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Nova aba');
  const gh = el(doc, 'a', { href: repoUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir no GitHub');
  bar.append(status, refreshBtn, open, gh);
  refreshBtn.addEventListener('click', () => onRefresh && onRefresh());

  const toggleBtn = el(doc, 'button', {
    type: 'button', 'data-bar-toggle': '', 'aria-expanded': 'false',
    'aria-label': 'Mostrar barra do repositório', title: 'Mostrar/esconder barra (Alt+B)',
  }, '▾');

  function apply() {
    bar.classList.toggle('open', visible);
    bar.hidden = !visible;
    toggleBtn.setAttribute('aria-expanded', String(visible));
    toggleBtn.setAttribute('aria-label', visible ? 'Esconder barra do repositório' : 'Mostrar barra do repositório');
    toggleBtn.textContent = visible ? '▴' : '▾';
    html.style.setProperty('--bar-h', visible ? BAR_H : '0px');
  }
  const api = {
    show() { visible = true; apply(); },
    hide() { visible = false; apply(); },
    toggle() { visible = !visible; apply(); },
    isVisible: () => visible,
    setStatus(t) { status.textContent = t || ''; },
  };
  toggleBtn.addEventListener('click', () => api.toggle());
  doc.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'b') { e.preventDefault(); api.toggle(); }
  });

  root.append(bar, toggleBtn);
  apply();
  return api;
}
