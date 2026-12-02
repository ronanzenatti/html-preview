export const REPORTER_MARK = 'data-htmlpreview-reporter';

// Avisa a página que embute o iframe (a ferramenta) quando algum recurso não carrega.
const SCRIPT = `<script ${REPORTER_MARK}>(function(){if(parent===window)return;var s={};addEventListener('error',function(e){var t=e.target;if(!t||t===window||!t.tagName)return;var u=t.currentSrc||t.src||t.href;if(!u||s[u])return;s[u]=1;try{parent.postMessage({htmlpreview:'missing',url:String(u)},'*')}catch(_){}},true);document.addEventListener('DOMContentLoaded',function(){try{parent.postMessage({htmlpreview:'ready'},'*')}catch(_){}})})();</script>`;

/** Insere o script o mais cedo possível sem desfazer o doctype (que evita o modo quirks). */
export function injectReporter(html) {
  if (html.includes(REPORTER_MARK)) return html;
  for (const re of [/<head(\s[^>]*)?>/i, /<html(\s[^>]*)?>/i, /^\s*<!doctype[^>]*>/i]) {
    const m = re.exec(html);
    if (m) {
      const at = m.index + m[0].length;
      return html.slice(0, at) + SCRIPT + html.slice(at);
    }
  }
  return SCRIPT + html;
}
