# GitHub HTML Preview

Cole o link de um repositório do GitHub com HTML/CSS/JS e veja o site renderizado.
Nada é armazenado: o site só existe enquanto a aba estiver aberta.

## Uso
- `https://htmlpreview-gh.vercel.app/?url=https://github.com/usuario/repo`
- Atalho: troque `github.com` por `htmlpreview-gh.vercel.app/gh` → `/gh/usuario/repo`
- Aceita `/tree/<branch>/<pasta>`, `/blob/<branch>/<arquivo>.html` e `raw.githubusercontent.com/...`
- A barra com o link do repositório começa escondida; use o botão ▾ (canto superior direito) ou `Alt+B`.

## Como funciona
- **SHELL** (`htmlpreview-gh.vercel.app`): barra + iframe + `/api/resolve` (Edge Function que descobre branch → SHA e lista os `.html`).
- **RENDER** (`htmlpreview-render.vercel.app`, origem separada): um Service Worker serve `/p/<owner>/<repo>/<sha>/<arquivo>` a partir do jsDelivr fixado no SHA (fallback: raw.githubusercontent), corrigindo o `Content-Type`.

## Desenvolvimento
```
npm install
npm run dev          # SHELL :3000, RENDER :3001 (imita o Vercel)
npm test             # unitários (vitest)
npx playwright install chromium && npm run test:e2e
BASE_URL=https://htmlpreview-gh.vercel.app npm run test:e2e   # contra produção
```

## Deploy (Vercel)
1. `vercel link`
2. `vercel env add GITHUB_TOKEN production` (token somente-leitura de repositórios públicos; sem ele vale o limite de 60 req/h por IP)
3. Adicione os dois domínios (`htmlpreview-gh.vercel.app` e `htmlpreview-render.vercel.app`) ao mesmo projeto. Se os nomes estiverem ocupados, altere `src/shared/config.js` e `vercel.json`.
4. `vercel --prod`

## Limites
Somente repositórios públicos. Arquivos acima de 20 MB (jsDelivr) caem para o raw.githubusercontent.
