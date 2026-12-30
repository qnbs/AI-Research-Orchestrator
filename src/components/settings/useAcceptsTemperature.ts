import { useSyncExternalStore } from 'react';
import { acceptsTemperature } from '../../services/providers/modelCatalog';
import {
  openRouterAcceptsTemperature,
  subscribeToOpenRouterModels,
} from '../../services/providers/openrouterCatalog';
import type { AIProviderSelection } from '../../services/providers/types';

/** The rule the requests follow. For OpenRouter it can change when the model list arrives. */
export const useAcceptsTemperature = (provider: AIProviderSelection, model: string): boolean =>
  useSyncExternalStore(subscribeToOpenRouterModels, () =>
    provider === 'openrouter'
      ? openRouterAcceptsTemperature(model)
      : acceptsTemperature(provider, model),
  );
