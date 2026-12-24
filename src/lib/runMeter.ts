/** Records who answered during a research run and what it cost, and enforces the cost limit. */
import type { AIAnswerInfo } from '../services/providers/types';
import { AppError } from './errors';

export interface RunUsage {
  /** Models named in the responses, in the order of their first answer. */
  models: string[];
  /** Sum of the costs that the provider reported; missing when it reported none. */
  costUsd?: number;
}

/** USD per 1M tokens. */
interface Price {
  input: number;
  output: number;
}

export interface RunMeter {
  record: (answer: AIAnswerInfo) => void;
  usage: () => RunUsage;
  /**
   * Call before each request. Throws when it would exceed the limit; otherwise returns the
   * number of output tokens that the rest of the limit pays for, if that is a real restriction.
   */
  allow: (tokens: { input: number; output: number }) => number | undefined;
}

/** No answer of a run is longer, so a larger allowance needs no limit in the request. */
const LONGEST_ANSWER_TOKENS = 32_000;

export function createRunMeter(limitUsd: number | null, price: Price | null): RunMeter {
  const models: string[] = [];
  let costUsd: number | undefined;
  return {
    record(answer) {
      if (answer.model && !models.includes(answer.model)) models.push(answer.model);
      if (answer.costUsd !== undefined) costUsd = (costUsd ?? 0) + answer.costUsd;
    },
    usage: () => ({ models: [...models], ...(costUsd === undefined ? {} : { costUsd }) }),
    allow({ input, output }) {
      if (limitUsd === null) return undefined;
      const spent = costUsd ?? 0;
      const rest = limitUsd - spent - ((price?.input ?? 0) * input) / 1_000_000;
      const affordable = price?.output ? Math.floor((rest * 1_000_000) / price.output) : Infinity;
      // Without a fixed price only the money already spent can be compared.
      const isOver = price ? rest < 0 || affordable < output : spent > 0 && spent >= limitUsd;
      if (isOver) {
        throw new AppError({
          code: 'RUN_COST_LIMIT',
          message: `The cost limit of $${limitUsd} for this run is reached.`,
          retryable: false,
          context: 'openrouter',
        });
      }
      return affordable < LONGEST_ANSWER_TOKENS ? affordable : undefined;
    },
  };
}
