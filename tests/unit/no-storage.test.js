import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const FORBIDDEN = /localStorage|sessionStorage|indexedDB|\bcaches\.|document\.cookie/;

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|html)$/.test(n)) out.push(p);
  }
  return out;
}

describe('ferramenta sem estado', () => {
  it('nenhum código usa armazenamento do navegador', () => {
    const files = ['src', 'api', 'public'].flatMap((d) => walk(d));
    expect(files.length).toBeGreaterThan(5);
    const hits = files.filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
