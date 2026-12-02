import { mimeFor } from '../shared/mime.js';
import { upstreamUrls } from './map.js';
import { injectReporter } from './inject.js';

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function errorPage(status, title, detail) {
  const body = `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>
<body style="font:16px system-ui;padding:2rem;color:#333"><h1>${esc(title)}</h1><p>${esc(detail)}</p></body>`;
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function firstOk(info) {
  let last = 0;
  for (const url of upstreamUrls(info)) {
    try {
      const res = await fetch(url);
      if (res.ok) return { res };
      last = res.status;
    } catch {
      last = last || 599;
    }
  }
  return { status: last };
}

/** Busca o arquivo no CDN e o devolve com o Content-Type correto. */
export async function serveFile(info, requestUrl) {
  const { res, status } = await firstOk(info);
  if (res) {
    const isHtml = /\.html?$/i.test(info.path);
    return new Response(isHtml ? injectReporter(await res.text()) : res.body, {
      status: 200,
      headers: {
        'Content-Type': mimeFor(info.path),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  if (status === 404 && !/\.[a-z0-9]+$/i.test(info.path) && !info.path.endsWith('/')) {
    const probe = await firstOk({ ...info, path: info.path + '/index.html' });
    if (probe.res) {
      probe.res.body?.cancel?.();
      const u = new URL(requestUrl);
      u.pathname += '/';
      return Response.redirect(u.href, 302);
    }
  }
  if (status === 404) return errorPage(404, 'Arquivo não encontrado', `Não existe no repositório: ${info.path}`);
  return errorPage(502, 'Não foi possível carregar o arquivo', `O CDN não respondeu para: ${info.path}`);
}
