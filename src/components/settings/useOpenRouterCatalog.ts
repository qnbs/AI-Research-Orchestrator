import { useEffect, useState } from 'react';
import {
  loadOpenRouterCatalog,
  type OpenRouterCatalog,
} from '../../services/providers/openrouterCatalog';
import type { StoredKey } from './useModelList';

export type CatalogState =
  { status: 'loading' | 'failed' } | { status: 'loaded'; catalog: OpenRouterCatalog };

const LOADING: CatalogState = { status: 'loading' };

/** Loads the model list while OpenRouter is selected, and again when the key changes. */
export function useOpenRouterCatalog(storedKey: StoredKey | null): CatalogState {
  // The answer belongs to one key: with another key other models are allowed.
  const [result, setResult] = useState<{ key: StoredKey | null; state: CatalogState } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const finish = (state: CatalogState) => {
      if (!controller.signal.aborted) setResult({ key: storedKey, state });
    };
    loadOpenRouterCatalog(controller.signal).then(
      (catalog) => finish({ status: 'loaded', catalog }),
      () => finish({ status: 'failed' }),
    );
    return () => controller.abort();
  }, [storedKey]);
  return result?.key === storedKey ? result.state : LOADING;
}
