const local = typeof location !== 'undefined' && location.hostname === 'localhost';

export const SHELL_ORIGIN = local ? 'http://localhost:3000' : 'https://preview-gh.vercel.app';
export const RENDER_ORIGIN = local ? 'http://localhost:3001' : 'https://preview-gh-render.vercel.app';
