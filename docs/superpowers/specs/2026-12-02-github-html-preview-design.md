# Análise do htmlpreview + Design da nova ferramenta (GitHub HTML Preview)

Data: 2026-12-02

## 1. Por que `htmlpreview.github.io/?https://github.com/AntonioVilas/projeto-integrador-flexbox` não funciona

### 1.1 Causa principal: o link aponta para o repositório, não para um arquivo
O htmlpreview só troca `github.com` → `raw.githubusercontent.com` e remove `/blob/`
(`htmlpreview.js`, linha 5). Para a URL da raiz do repositório isso gera:

```
https://raw.githubusercontent.com/AntonioVilas/projeto-integrador-flexbox   -> HTTP 404 (verificado)
```

O raw exige `owner/repo/<branch>/<arquivo>`. O link correto para o htmlpreview seria:

```
https://htmlpreview.github.io/?https://github.com/AntonioVilas/projeto-integrador-flexbox/blob/main/index.html
```
(`raw.githubusercontent.com/.../main/index.html` → HTTP 200, verificado)

### 1.2 Limitações estruturais do htmlpreview (motivo para uma ferramenta nova)
| Problema | Efeito |
|---|---|
| Sem manutenção desde 2021-07 (último commit) | Bugs não corrigidos |
| Usa `document.write` sobre a própria página | Scripts rodam fora de ordem; `DOMContentLoaded` é falsificado; `defer`/`type="module"` quebram |
| Reescreve só `<link rel=stylesheet>`, `<script>` e `<a>` | `fetch()`, `import`, `url()` dentro do CSS para outros arquivos, `@import`, JSON, fontes locais não são tratados de forma confiável |
| Fallback para proxy de terceiros (`api.codetabs.com`) | Instável, lento, fora do nosso controle |
| Código do aluno roda na **mesma origem** do htmlpreview | Sem isolamento |
| Não aceita URL da raiz do repo nem descobre a branch padrão | Exatamente o erro do caso acima |
| `raw.githubusercontent.com` devolve HTML/JS como `text/plain` | Por isso precisa de todo o malabarismo de reescrita |

### 1.3 Problemas no próprio repositório do aluno (corrigir lá)
| Arquivo | Problema | Correção |
|---|---|---|
| `index.html` `<link href="https://fonts.googleapis.com/css?⏎ family=Nunito...">` | Quebra de linha dentro da URL: o navegador remove o `⏎` mas mantém os espaços (`css?%20%20%20%20family=`), a fonte Nunito não carrega | URL em uma linha só: `https://fonts.googleapis.com/css2?family=Nunito:ital,wght@0,400;0,700;1,400&display=swap` |
| `index.html` `<html>` | Falta `lang` | `<html lang="pt-BR">` |
| `index.html` `.sobre-img` | `<div class="sobre-img">` aninhado dentro de outro e fechamento `</div>` invertido | Duas divs irmãs, cada uma com sua imagem |
| `index.html` `<a href="+5521999999999">` | Vira link relativo para um arquivo inexistente | `href="tel:+5521999999999"` |
| `index.html` newsletter | `<input type="text">` sem `name`/`label`; `submit` recarrega a página | `type="email"`, `name="email"`, `required`, `aria-label` |
| `index.html` | Vários `<h1>` na mesma página | Um `<h1>` (introdução); seções com `<h2>` |
| `image/*.jfif` | Formato pouco suportado fora de navegadores (servido como `image/jpeg`, funciona, mas editores/CDNs estranham) | Renomear para `.jpg` (ou converter para `.webp`) e atualizar `src` |
| Repositório | GitHub Pages desligado (`has_pages: false`) | Opcional: Settings → Pages → `main` / root dá uma URL oficial `antoniovilas.github.io/projeto-integrador-flexbox` |

## 2. Requisitos da nova ferramenta
1. Recebe um link do GitHub (raiz do repo, `/tree/<ref>/<pasta>`, `/blob/<ref>/<arquivo>.html` ou `raw.githubusercontent.com/...`) e renderiza o site (HTML + CSS + JS + imagens + fontes + `fetch` de arquivos do repo).
2. Barra superior com o link do repositório: **inicia escondida**; um botão pequeno a faz aparecer/esconder. Quando visível, empurra o site para baixo (não cobre o conteúdo).
3. **Sem estado**: nada de banco, cookies, `localStorage`, `sessionStorage`, IndexedDB, Cache Storage, analytics. Tudo vem da URL; fechou a aba, acabou.
4. Confiável e rápido; hospedagem estática (Vercel ou GitHub Pages).

## 3. Decisão de hospedagem: **Vercel**
| Critério | Vercel | GitHub Pages |
|---|---|---|
| Isolar o código do aluno numa origem separada | Dois domínios `*.vercel.app` no mesmo projeto; `vercel.app` está na Public Suffix List → sites diferentes de verdade | Todo repo de um usuário fica em `usuario.github.io` (mesma origem); isolar exige outra conta/org ou domínio próprio |
| Resolver branch → commit (SHA) sem estourar o limite de 60 req/h por IP da API do GitHub (laboratório escolar = 1 IP para a turma toda) | Edge Function com `GITHUB_TOKEN` (5000 req/h) + cache de CDN de 30 s | Impossível sem servidor; turma inteira estoura o limite |
| Performance de entrega | CDN global/edge | CDN Fastly, equivalente |

GitHub Pages só seria preferível sem orçamento para domínio separado e sem necessidade da API — não é o caso.

## 4. Arquitetura

```
Navegador
 ┌───────────────────────────── SHELL (preview-gh.vercel.app) ─────────────────────────────┐
 │ [botão ▾]  barra: owner/repo @ main (abc1234) · Abrir no GitHub · Atualizar · Nova aba   │
 │ ┌──────────────── iframe (RENDER: preview-gh-render.vercel.app) ──────────────────────┐ │
 │ │ /p/<owner>/<repo>/<sha>/<caminho>  ← documento real, navegação normal, #âncoras ok  │ │
 │ │ Service Worker intercepta cada request /p/...  →  jsDelivr @sha  (fallback raw @sha) │ │
 │ │ e devolve com Content-Type correto pela extensão                                     │ │
 │ └──────────────────────────────────────────────────────────────────────────────────────┘ │
 └──────────────────────────────────────────────────────────────────────────────────────────┘
        │ GET /api/resolve?owner&repo&ref  (Edge Function, GITHUB_TOKEN, s-maxage=30)
        ▼
   api.github.com: branch padrão, SHA do commit, árvore de arquivos (.html)
```

Decisões:
- **Fonte dos arquivos: jsDelivr fixado no SHA** (`cdn.jsdelivr.net/gh/o/r@<sha>/caminho`): CORS liberado, cache `immutable` de 1 ano, CDN global, sem limite por IP. jsDelivr com nome de branch cacheia até 12 h (aluno não veria o último push) — por isso sempre usamos o SHA. jsDelivr serve HTML como `text/plain` (verificado) → o SW corrige o tipo.
- **Fallback: `raw.githubusercontent.com/o/r/<sha>/caminho`** quando jsDelivr falhar (arquivo > 20 MB, repo > 50 MB, 403/5xx).
- **Sem reescrita de HTML**: o SW entrega arquivos como um servidor estático; o navegador resolve caminhos relativos sozinho. Caminhos absolutos (`/style.css`) são mapeados usando a URL do cliente (`clientId`) que fez o pedido.
- **Sem Cache Storage**: o SW só repassa `fetch`; o cache é o HTTP cache normal do navegador (URLs com SHA são imutáveis). O registro do SW é código da ferramenta, não dado do usuário.
- **Primeira visita à origem RENDER**: `/p/*` cai em `boot.html`, que registra o SW, espera ativar e recarrega a mesma URL.
- **"Atualizar"** chama `/api/resolve` de novo; se o SHA mudou, troca o `src` do iframe.

## 5. Formatos de URL aceitos
```
SHELL/?url=https://github.com/o/r
SHELL/?url=https://github.com/o/r/tree/<ref>/<pasta>
SHELL/?url=https://github.com/o/r/blob/<ref>/<pasta>/<arquivo>.html
SHELL/?url=https://raw.githubusercontent.com/o/r/<ref>/<arquivo>.html
SHELL/gh/o/r[/tree/<ref>/<pasta>]          (atalho: troque github.com por SHELL/gh)
```
Sem arquivo explícito → `index.html` da pasta; se não existir, a tela mostra a lista de `.html` do repo para escolher.
