# GitHub HTML Preview — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ferramenta web sem estado que recebe um link do GitHub e renderiza o site (HTML/CSS/JS) com uma barra superior recolhível mostrando o link do repositório.

**Architecture:** Um projeto Vercel com dois domínios: SHELL (barra + iframe + Edge Function `/api/resolve`) e RENDER (origem isolada com Service Worker que serve `/p/<owner>/<repo>/<sha>/<path>` a partir do jsDelivr fixado no SHA, com fallback para raw.githubusercontent). Nenhum armazenamento no cliente ou servidor.

**Tech Stack:** JavaScript ES2022 sem framework, esbuild (bundle de `shell.js` e `sw.js`), Vercel Edge Functions, Vitest (unitário), Playwright Chromium (e2e), Node 20+.

**Spec:** `docs/superpowers/specs/2026-12-02-github-html-preview-design.md`

## Global Constraints
- Proibido: `localStorage`, `sessionStorage`, `indexedDB`, `caches` (Cache Storage), cookies, analytics, qualquer persistência no servidor. Um teste (Task 6) faz grep no build e falha se aparecerem.
- Domínios: SHELL `preview-gh.vercel.app`, RENDER `preview-gh-render.vercel.app` (constantes em `src/shared/config.js`; local: `http://localhost:3000` e `http://localhost:3001`).
- Origem dos arquivos: `https://cdn.jsdelivr.net/gh/{owner}/{repo}@{sha}/{path}`; fallback `https://raw.githubusercontent.com/{owner}/{repo}/{sha}/{path}`.
- Barra: altura `44px`; começa **sempre escondida**; quando visível, o iframe começa em `top: 44px` (não sobrepõe).
- `/api/resolve` responde com `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`; árvore por SHA com `s-maxage=31536000, immutable`.
- iframe: `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"` (o `allow-same-origin` refere-se à origem RENDER, nunca à SHELL).
- Textos da interface em português do Brasil.
- Variável de ambiente `GITHUB_TOKEN` (fine-grained, somente leitura de repositórios públicos) apenas no servidor.

## Review Focus
1. Branch com barra no nome (`feature/nova-home`) em `/tree/feature/nova-home/site` — esperado: resolve a branch certa e a pasta `site`. Teste na Task 2 (`resolveRefAndPath`).
2. Site que usa caminho absoluto (`<link href="/style.css">`, `fetch('/dados.json')`) — esperado: carrega do repo, não 404 da RENDER. Teste na Task 3 (`mapRequest` com client URL).
3. Repo sem `index.html` na pasta pedida — esperado: tela lista os `.html` do repo em vez de página em branco. Teste e2e na Task 6.
4. Push novo enquanto a aba está aberta — esperado: botão "Atualizar" busca o novo SHA e recarrega o iframe. Teste na Task 4 (`refresh` troca `src` quando SHA muda).
5. Repo inexistente/privado ou API do GitHub fora — esperado: mensagem clara em português; se só a API falhar, cai para modo raw com o nome da branch (sem SHA) e aviso. Testes na Task 2 e Task 4.

---

## File Structure
```
package.json            scripts: build, test, test:e2e, dev
vercel.json             rewrites por host, headers
build.mjs               esbuild: src/shell/main.js→public/shell.js, src/render/sw.js→public/render/sw.js
api/resolve.js          Edge Function (branch padrão, SHA, lista de .html)
src/shared/config.js    SHELL_ORIGIN, RENDER_ORIGIN por hostname
src/shared/github-url.js parseGithubUrl()
src/shared/mime.js      mimeFor()
src/render/map.js       mapRequest(), upstreamUrls()
src/render/sw.js        Service Worker (fetch handler)
src/shell/main.js       boot da shell, chamada a /api/resolve, iframe
src/shell/bar.js        barra recolhível
public/index.html       página SHELL (form de URL + container)
public/shell.css
public/render/boot.html registra SW e recarrega
tests/unit/*.test.js
tests/e2e/*.spec.js
```

### Task 1: Scaffold + `parseGithubUrl` + `mimeFor`

**Files:**
- Create: `package.json`, `build.mjs`, `src/shared/github-url.js`, `src/shared/mime.js`, `src/shared/config.js`
- Test: `tests/unit/github-url.test.js`, `tests/unit/mime.test.js`

**Interfaces:**
- Produces: `parseGithubUrl(input: string) -> { owner: string, repo: string, kind: 'repo'|'tree'|'blob'|'raw', rest: string } | null` — `rest` é tudo depois de `tree/`, `blob/` ou `owner/repo/` no raw (ref + caminho ainda juntos, sem barra inicial); `''` para `kind:'repo'`. Remove `.git`, query, hash e barra final.
- Produces: `mimeFor(path: string) -> string`
- Produces: `config.js` exporta `SHELL_ORIGIN`, `RENDER_ORIGIN`.

- [ ] **Step 1: Testes que falham**
```js
expect(parseGithubUrl('https://github.com/AntonioVilas/projeto-integrador-flexbox'))
  .toEqual({ owner:'AntonioVilas', repo:'projeto-integrador-flexbox', kind:'repo', rest:'' });
expect(parseGithubUrl('github.com/o/r.git/')).toEqual({ owner:'o', repo:'r', kind:'repo', rest:'' });
expect(parseGithubUrl('https://github.com/o/r/tree/feature/x/site')).toMatchObject({ kind:'tree', rest:'feature/x/site' });
expect(parseGithubUrl('https://github.com/o/r/blob/main/a/b.html?plain=1#L3')).toMatchObject({ kind:'blob', rest:'main/a/b.html' });
expect(parseGithubUrl('https://raw.githubusercontent.com/o/r/main/index.html')).toMatchObject({ kind:'raw', rest:'main/index.html' });
expect(parseGithubUrl('https://gitlab.com/o/r')).toBeNull();
expect(parseGithubUrl('https://github.com/o')).toBeNull();
expect(mimeFor('a/index.html')).toBe('text/html; charset=utf-8');
expect(mimeFor('x.CSS')).toBe('text/css; charset=utf-8');
expect(mimeFor('m.mjs')).toBe('text/javascript; charset=utf-8');
expect(mimeFor('i.jfif')).toBe('image/jpeg');
expect(mimeFor('f.woff2')).toBe('font/woff2');
expect(mimeFor('d.json')).toBe('application/json; charset=utf-8');
expect(mimeFor('s.svg')).toBe('image/svg+xml');
expect(mimeFor('sem-extensao')).toBe('application/octet-stream');
```
Tabela mínima de `mimeFor`: html, htm, css, js, mjs, json, txt, md, xml, svg, png, jpg, jpeg, jfif, gif, webp, avif, ico, bmp, woff, woff2, ttf, otf, mp3, wav, ogg, mp4, webm, pdf, wasm.

- [ ] **Step 2:** `npx vitest run tests/unit` → FAIL (módulos não existem)
- [ ] **Step 3:** Implementar os três módulos e `package.json` (devDeps: `vitest`, `esbuild`, `@playwright/test`, `vercel`; `"type":"module"`). `config.js`: se `location.hostname === 'localhost'` usa as origens locais.
- [ ] **Step 4:** `npx vitest run tests/unit` → PASS
- [ ] **Step 5:** `git init && git add -A && git commit -m "feat: url parser, mime table, config"`

### Task 2: Edge Function `/api/resolve`

**Files:**
- Create: `api/resolve.js`
- Test: `tests/unit/resolve.test.js` (mock de `fetch` global)

**Interfaces:**
- Consumes: nada além de `fetch` e `process.env.GITHUB_TOKEN`.
- Produces: `GET /api/resolve?owner=&repo=&kind=&rest=` → `200 { owner, repo, ref, sha, dir, file|null, htmlFiles: string[] }`; `404 { error:'repo_not_found' }`; `404 { error:'no_html' }`; `502 { error:'github_unavailable', fallbackRef }`.
- Produces (exportado para teste): `resolveRefAndPath(rest: string, kind: string, tryRef: (ref:string)=>Promise<string|null>, defaultBranch: string) -> Promise<{ ref, sha, path }>`

- [ ] **Step 1: Testes que falham**
```js
// tryRef devolve SHA só para 'feature/x'
await expect(resolveRefAndPath('feature/x/site','tree',tryRef,'main'))
  .resolves.toEqual({ ref:'feature/x', sha:'abc', path:'site' });
await expect(resolveRefAndPath('','repo',tryRef,'main'))   // usa branch padrão
  .resolves.toMatchObject({ ref:'main', path:'' });
// handler: repo 404 no GitHub → status 404, body.error === 'repo_not_found'
// handler: rest='main/' e árvore sem index.html → 200, file:null, htmlFiles:['paginas/a.html']
// handler: rest='main/a/b.html' → file:'a/b.html', dir:'a'
// handler: GitHub 403 rate limit → 502 { error:'github_unavailable', fallbackRef:'main' }
// handler: header Cache-Control === 'public, s-maxage=30, stale-while-revalidate=60'
```
- [ ] **Step 2:** `npx vitest run tests/unit/resolve.test.js` → FAIL
- [ ] **Step 3:** Implementar. `export const config = { runtime: 'edge' }`. Fluxo: `GET /repos/{o}/{r}` (branch padrão) → `resolveRefAndPath` testando prefixos de `rest` do **mais curto para o mais longo** com `GET /repos/{o}/{r}/commits/{ref}` + `Accept: application/vnd.github.sha` → `GET /repos/{o}/{r}/git/trees/{sha}?recursive=1` para listar `.html` e decidir `file` (`blob`/`raw` = o caminho; senão `<dir>/index.html` se existir). Header `Authorization: Bearer ${GITHUB_TOKEN}` quando definido.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** `git commit -m "feat: /api/resolve edge function"`

### Task 3: Origem RENDER — `mapRequest` + Service Worker + boot

**Files:**
- Create: `src/render/map.js`, `src/render/sw.js`, `public/render/boot.html`
- Test: `tests/unit/map.test.js`

**Interfaces:**
- Consumes: `mimeFor` (Task 1).
- Produces: `mapRequest(requestUrl: string, clientUrl: string|null, renderOrigin: string) -> { owner, repo, sha, path } | null` — `null` = não interceptar.
- Produces: `upstreamUrls({owner,repo,sha,path}) -> [jsdelivrUrl, rawUrl]`.
- Produces: rota `RENDER/p/<owner>/<repo>/<sha>/<path>` servindo o arquivo com `Content-Type` de `mimeFor`.

- [ ] **Step 1: Testes que falham**
```js
const R='https://render.test';
expect(mapRequest(`${R}/p/o/r/abc/css/a.css`, null, R)).toEqual({ owner:'o', repo:'r', sha:'abc', path:'css/a.css' });
expect(mapRequest(`${R}/p/o/r/abc/site/`, null, R)).toMatchObject({ path:'site/index.html' });
expect(mapRequest(`${R}/p/o/r/abc/a%20b.png`, null, R)).toMatchObject({ path:'a b.png' });
expect(mapRequest(`${R}/style.css`, `${R}/p/o/r/abc/index.html`, R)).toMatchObject({ path:'style.css' }); // caminho absoluto
expect(mapRequest(`${R}/sw.js`, null, R)).toBeNull();
expect(mapRequest('https://fonts.googleapis.com/css2?family=X', `${R}/p/o/r/abc/`, R)).toBeNull();
expect(upstreamUrls({owner:'o',repo:'r',sha:'abc',path:'a b.png'})).toEqual([
  'https://cdn.jsdelivr.net/gh/o/r@abc/a%20b.png',
  'https://raw.githubusercontent.com/o/r/abc/a%20b.png']);
```
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Implementar `map.js`. `sw.js`: `install` → `skipWaiting()`; `activate` → `clients.claim()`; `fetch` → `mapRequest(req.url, client?.url)` (client via `self.clients.get(event.clientId || event.resultingClientId)`); se não nulo, tenta as URLs de `upstreamUrls` em ordem (próxima em erro de rede ou status ≠ 2xx, exceto 404 do raw que é final) e devolve `new Response(body, { status, headers: { 'Content-Type': mimeFor(path), 'Cache-Control': 'no-store' } })`; 404 final → página HTML simples "Arquivo não encontrado no repositório: <path>". Para navegação em pasta sem barra final cujo upstream dá 404, tentar `<path>/index.html`. Sem `caches.*`. `boot.html`: registra `/sw.js` (scope `/`), aguarda `navigator.serviceWorker.ready` e `controllerchange`, então `location.replace(location.href)`; mostra "Carregando…"; se SW não suportado, mostra mensagem.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** `git commit -m "feat: render origin service worker"`

### Task 4: SHELL — página, barra recolhível, iframe

**Files:**
- Create: `public/index.html`, `public/shell.css`, `src/shell/main.js`, `src/shell/bar.js`
- Test: `tests/unit/shell.test.js` (Vitest com `environment: 'jsdom'`)

**Interfaces:**
- Consumes: `parseGithubUrl`, `config` (Task 1); `/api/resolve` (Task 2); rota `/p/...` (Task 3).
- Produces: `createBar(root: HTMLElement, info: { repoUrl, label, onRefresh, openUrl }) -> { show(), hide(), toggle(), isVisible(): boolean }`
- Produces: `buildFrameSrc(renderOrigin, { owner, repo, sha, file, dir }) -> string`
- Produces: `refresh(state, frame, fetchResolve) -> Promise<boolean>` (true se SHA mudou e `src` foi trocado)

- [ ] **Step 1: Testes que falham**
```js
const bar = createBar(document.body, { repoUrl:'https://github.com/o/r', label:'o/r @ main (abc1234)', onRefresh(){}, openUrl:'x' });
expect(bar.isVisible()).toBe(false);                               // começa escondida
expect(document.querySelector('[data-bar-toggle]')).not.toBeNull();
bar.toggle(); expect(bar.isVisible()).toBe(true);
expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('44px');
bar.toggle(); expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('0px');
expect(document.querySelector('[data-bar] a[href="https://github.com/o/r"]')).not.toBeNull();
expect(buildFrameSrc('https://render.test',{owner:'o',repo:'r',sha:'abc',file:'a/b.html'}))
  .toBe('https://render.test/p/o/r/abc/a/b.html');
// refresh: fetchResolve devolve sha 'def' ≠ 'abc' → frame.src termina em '/p/o/r/def/...' e retorna true
// refresh: mesmo sha → retorna false e src inalterado
// main: /api/resolve 502 → frame usa ref 'main' no lugar do sha e aviso "Modo limitado" visível na barra
```
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Implementar.
  - `index.html`: sem `?url` → formulário "Cole o link do GitHub" (GET para `/` com `url`). Com URL inválida → mesmo formulário com erro "Link inválido. Use https://github.com/usuario/repositorio".
  - Layout: `iframe` `position:fixed; inset: var(--bar-h) 0 0 0; width:100%; height:calc(100% - var(--bar-h)); border:0`. Barra `position:fixed; top:0; height:44px`, `transform: translateY(-100%)` quando escondida, transição 150 ms.
  - Botão de toggle: 28×28 px, canto superior direito, semitransparente (`opacity:.5`, `1` no hover/focus), `aria-expanded`, `aria-label="Mostrar barra do repositório"`/"Esconder…"; atalho `Alt+B`.
  - Conteúdo da barra: link do repo (`https://github.com/o/r/tree/<ref>/<dir>`), rótulo `o/r @ ref (sha7)`, botões "Atualizar", "Nova aba" (abre `buildFrameSrc`), "Abrir no GitHub".
  - `no_html` → lista de links dos `htmlFiles`; `repo_not_found` → "Repositório não encontrado ou privado".
  - `<title>` = `o/r — Preview`.
  - Rota `/gh/o/r/...` → convertida para `https://github.com/o/r/...` e tratada igual.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** `git commit -m "feat: shell with collapsible repo bar"`

### Task 5: Vercel config + dev local com duas origens

**Files:**
- Create: `vercel.json`, `scripts/dev.mjs`

- [ ] **Step 1:** `vercel.json`:
  - Host `preview-gh-render.vercel.app` (`has:[{type:'host',value:...}]`): `/sw.js` → `/render/sw.js`; `/p/(.*)` → `/render/boot.html`; demais → `/render/boot.html`. Header em `/render/sw.js`: `Cache-Control: no-cache`, `Service-Worker-Allowed: /`.
  - Host SHELL: `/gh/(.*)` → `/index.html`. Headers: `Content-Security-Policy: frame-src https://preview-gh-render.vercel.app; default-src 'self'`, `Referrer-Policy: no-referrer`.
  - Header na RENDER: `Content-Security-Policy: frame-ancestors https://preview-gh.vercel.app http://localhost:3000`.
- [ ] **Step 2:** `scripts/dev.mjs`: roda `node build.mjs --watch`, `vercel dev --listen 3000` (SHELL + API) e um servidor estático mínimo em `:3001` que aplica as mesmas regras da RENDER.
- [ ] **Step 3:** `npm run dev`; abrir `http://localhost:3000/?url=https://github.com/AntonioVilas/projeto-integrador-flexbox` → página FlexBlog aparece, barra escondida, botão no canto.
- [ ] **Step 4:** `git commit -m "chore: vercel routing and local dev"`

### Task 6: E2E + verificação "sem estado"

**Files:**
- Create: `tests/e2e/preview.spec.js`, `tests/e2e/no-storage.test.js`, `playwright.config.js`

- [ ] **Step 1: Testes**
```js
// fixture pinada: AntonioVilas/projeto-integrador-flexbox @ e0bab1e21148585f1e3e56599b3c2856cd1f9906
// 1. repo raiz → frame contém h1 'Novos valores e' ; getComputedStyle(.menu-bg).backgroundColor === 'rgb(34, 139, 69)' ; img[src="image/1.jfif"].naturalWidth > 0
// 2. barra: invisível ao carregar; clique no toggle → visível; frame boundingBox.y === 44
// 3. clique em <a href="#sobre"> dentro do frame → URL do frame termina com '#sobre' e não recarrega a shell
// 4. blob URL de arquivo .html específico renderiza esse arquivo
// 5. repo de teste sem index.html → lista de .html visível
// 6. repo inexistente → texto 'Repositório não encontrado ou privado'
// 7. após navegar e fechar: context.storageState() → cookies [] e origins [] (sem localStorage)
// no-storage.test.js (Vitest): lê public/**/*.js e api/*.js; falha se casar /localStorage|sessionStorage|indexedDB|caches\.|document\.cookie/
```
- [ ] **Step 2:** `npx playwright test` com `npm run dev` ativo → PASS; `npx vitest run` → PASS
- [ ] **Step 3:** `git commit -m "test: e2e preview and no-storage guard"`

### Task 7: Deploy

- [ ] **Step 1:** Criar repo GitHub, `vercel link`, `vercel env add GITHUB_TOKEN production`.
- [ ] **Step 2:** Em Vercel → Domains adicionar `preview-gh.vercel.app` e `preview-gh-render.vercel.app` ao mesmo projeto (ajustar nomes em `config.js`/`vercel.json` se estiverem ocupados).
- [ ] **Step 3:** `vercel --prod`; rodar Playwright com `BASE_URL=https://preview-gh.vercel.app` → PASS.
- [ ] **Step 4:** README curto: como usar (`/gh/usuario/repo` ou `?url=`), limites (repos públicos, arquivos ≤ 20 MB via jsDelivr senão raw).
