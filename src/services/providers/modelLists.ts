import { curatedModelsForProvider, successorOfRetiredModel } from './modelCatalog';
import type { AIProviderId } from './types';

/** Words in the names of models that do not turn a chat prompt into text. */
const OTHER_KINDS =
  /(?:^|-)(?:audio|codex|computer-use|embedding|image|instruct|live|realtime|robotics|search|transcribe|translate|tts|whisper)(?:-|$)/;

/** Whether the app can use a model of the vendor's own list for its reports. */
export function isTextModel(provider: AIProviderId, model: string): boolean {
  if (OTHER_KINDS.test(model) || successorOfRetiredModel(model, provider)) return false;
  switch (provider) {
    case 'gemini':
      return model.startsWith('gemini-');
    case 'openai':
      // The `-pro` models only answer on the Responses API, which the app does not use.
      return /^(?:gpt-\d|o\d)/.test(model) && !/-pro(?:-|$)/.test(model);
    default:
      return true;
  }
}

/** The recommended models that the list contains come first, the rest keeps its order. */
export function sortModelList(provider: AIProviderId, models: readonly string[]): string[] {
  const listed = new Set(models);
  const { modelSuggestions } = curatedModelsForProvider(provider);
  return [...new Set([...modelSuggestions.filter((model) => listed.has(model)), ...models])];
}
