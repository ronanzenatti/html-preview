import { describe, it, expect } from 'vitest';
import { mimeFor } from '../../src/shared/mime.js';

describe('mimeFor', () => {
  it('maps known extensions', () => {
    expect(mimeFor('a/index.html')).toBe('text/html; charset=utf-8');
    expect(mimeFor('x.CSS')).toBe('text/css; charset=utf-8');
    expect(mimeFor('m.mjs')).toBe('text/javascript; charset=utf-8');
    expect(mimeFor('i.jfif')).toBe('image/jpeg');
    expect(mimeFor('f.woff2')).toBe('font/woff2');
    expect(mimeFor('d.json')).toBe('application/json; charset=utf-8');
    expect(mimeFor('s.svg')).toBe('image/svg+xml');
  });
  it('falls back to octet-stream', () => {
    expect(mimeFor('sem-extensao')).toBe('application/octet-stream');
  });
});
