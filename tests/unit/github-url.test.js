import { describe, it, expect } from 'vitest';
import { parseGithubUrl } from '../../src/shared/github-url.js';

describe('parseGithubUrl', () => {
  it('repo root', () => {
    expect(parseGithubUrl('https://github.com/AntonioVilas/projeto-integrador-flexbox'))
      .toEqual({ owner: 'AntonioVilas', repo: 'projeto-integrador-flexbox', kind: 'repo', rest: '' });
  });
  it('strips .git and trailing slash, no scheme', () => {
    expect(parseGithubUrl('github.com/o/r.git/')).toEqual({ owner: 'o', repo: 'r', kind: 'repo', rest: '' });
  });
  it('tree with slash in branch', () => {
    expect(parseGithubUrl('https://github.com/o/r/tree/feature/x/site')).toMatchObject({ kind: 'tree', rest: 'feature/x/site' });
  });
  it('blob strips query and hash', () => {
    expect(parseGithubUrl('https://github.com/o/r/blob/main/a/b.html?plain=1#L3')).toMatchObject({ kind: 'blob', rest: 'main/a/b.html' });
  });
  it('raw', () => {
    expect(parseGithubUrl('https://raw.githubusercontent.com/o/r/main/index.html')).toMatchObject({ kind: 'raw', rest: 'main/index.html' });
  });
  it('rejects other hosts and incomplete urls', () => {
    expect(parseGithubUrl('https://gitlab.com/o/r')).toBeNull();
    expect(parseGithubUrl('https://github.com/o')).toBeNull();
    expect(parseGithubUrl('')).toBeNull();
    expect(parseGithubUrl('lixo')).toBeNull();
  });
});
