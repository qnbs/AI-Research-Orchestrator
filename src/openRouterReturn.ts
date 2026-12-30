/**
 * Takes the one-time code of the OpenRouter sign-in out of the address bar.
 *
 * Runs before anything else (see `index.tsx`), so neither the history nor a copied address keeps
 * the code. What came back stays in memory until `finishOpenRouterSignIn` asks for it.
 */
export const SIGN_IN_STORAGE_KEY = 'aro-openrouter-sign-in';

export interface OpenRouterReturn {
  code: string | null;
  state: string | null;
}

let returned: OpenRouterReturn | null = null;

export function captureOpenRouterReturn(): void {
  const url = new URL(window.location.href);
  const { searchParams } = url;
  const [code, state] = [searchParams.get('code'), searchParams.get('state')];
  const isWaiting = sessionStorage.getItem(SIGN_IN_STORAGE_KEY) !== null;
  // Without a code the user has cancelled, or opened the app again while signing in elsewhere.
  const isRefusal = isWaiting && searchParams.has('error');
  if (code === null && !isRefusal) return;
  returned = { code, state };
  for (const name of ['code', 'state', 'error', 'error_description']) searchParams.delete(name);
  url.hash = '#settings';
  window.history.replaceState(null, '', url);
}

/** Hands the result over once. */
export function takeOpenRouterReturn(): OpenRouterReturn | null {
  const result = returned;
  returned = null;
  return result;
}
