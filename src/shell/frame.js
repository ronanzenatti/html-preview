const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

export function buildFrameSrc(renderOrigin, { owner, repo, sha, file }) {
  return `${renderOrigin}/p/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(sha)}/${enc(file)}`;
}

/**
 * Pergunta o commit mais recente; se o SHA mudou, recarrega o iframe.
 * @returns {Promise<boolean>} true se o SHA mudou
 */
export async function refresh(state, frame, fetchResolve) {
  const data = await fetchResolve();
  if (!data || !data.sha || data.sha === state.sha) return false;
  state.sha = data.sha;
  if (data.ref) state.ref = data.ref;
  if (data.file) state.file = data.file;
  if (data.files) state.files = data.files;
  state.limited = false;
  frame.src = buildFrameSrc(state.renderOrigin, state);
  return true;
}
