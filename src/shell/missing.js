/** Caminho (relativo ao repo) de uma URL da origem RENDER que falhou; null se não for do repo atual. */
export function missingPathFromUrl(url, renderOrigin, { owner, repo, sha }) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.origin !== renderOrigin) return null;
  const prefix = `/p/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(sha)}/`;
  if (!u.pathname.startsWith(prefix)) return null;
  try { return decodeURIComponent(u.pathname.slice(prefix.length)); } catch { return u.pathname.slice(prefix.length); }
}

/** Sugere um arquivo existente com o mesmo nome (ignorando maiúsculas e pasta). */
export function suggestPath(missing, files) {
  if (!Array.isArray(files)) return null;
  const base = (p) => p.slice(p.lastIndexOf('/') + 1).toLowerCase();
  const want = base(missing);
  return files.find((f) => base(f) === want) || null;
}

/** Painel fixo no rodapé listando arquivos que a página pediu e não existem no repositório. */
export function createMissingPanel(root) {
  const doc = root.ownerDocument || document;
  const seen = new Set();
  let box = null, list = null;

  function ensure() {
    if (box) return;
    box = doc.createElement('div');
    box.setAttribute('data-missing', '');
    box.setAttribute('role', 'alert');
    const title = doc.createElement('strong');
    title.textContent = 'Arquivos não encontrados no repositório:';
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Fechar aviso');
    close.addEventListener('click', () => api.clear());
    list = doc.createElement('ul');
    box.append(close, title, list);
    root.append(box);
  }
  const api = {
    add(path, suggestion) {
      if (seen.has(path)) return;
      seen.add(path);
      ensure();
      const li = doc.createElement('li');
      const code = doc.createElement('code');
      code.textContent = path;
      li.append(code);
      if (suggestion) {
        li.append(doc.createTextNode(' — Você quis dizer '));
        const s = doc.createElement('code');
        s.textContent = suggestion;
        li.append(s, doc.createTextNode('? Corrija o caminho no HTML/CSS do projeto.'));
      }
      list.append(li);
    },
    clear() {
      seen.clear();
      if (box) box.remove();
      box = list = null;
    },
  };
  return api;
}
