import { useEffect, useState } from 'react';
import {
  loadOpenRouterCatalog,
  type OpenRouterCatalog,
} from '../../services/providers/openrouterCatalog';
import type { StoredKey } from './useModelList';

export type CatalogState =
  { status: 'loading' | 'failed' } | { status: 'loaded'; catalog: OpenRouterCatalog };

/** Loads the model list while OpenRouter is selected, and again when the key changes. */
export function useOpenRouterCatalog(storedKey: StoredKey | null): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    loadOpenRouterCatalog(controller.signal).then(
      (catalog) => {
        if (!controller.signal.aborted) setState({ status: 'loaded', catalog });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'failed' });
      },
    );
    return () => controller.abort();
  }, [storedKey]);
  return state;
}
