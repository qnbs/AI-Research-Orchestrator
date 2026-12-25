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
export interface Price {
  input: number;
  output: number;
}

export interface RunMeter {
  record: (answer: AIAnswerInfo) => void;
  usage: () => RunUsage;
  /** Whether any model has answered, and so may have cost something. */
  hasAnswers: () => boolean;
  /**
   * Call before each request. Throws when it would exceed the limit; otherwise returns the
   * number of output tokens that the rest of the limit pays for, if that is a real restriction.
   */
  allow: (tokens: { input: number; output: number }) => number | undefined;
  /** Goes with each request, so that nobody may charge more than `allow` calculates with. */
  maxPrice?: Price;
}

/** No answer of a run is longer, so a larger allowance needs no limit in the request. */
const LONGEST_ANSWER_TOKENS = 32_000;

const limitReached = (limitUsd: number): AppError =>
  new AppError({
    code: 'RUN_COST_LIMIT',
    message: `The cost limit of $${limitUsd} for this run is reached.`,
    retryable: false,
    context: 'openrouter',
  });

const priceUnknown = (): AppError =>
  new AppError({
    code: 'RUN_PRICE_UNKNOWN',
    message: 'The price of this model is unknown, so a cost limit of zero cannot be kept.',
    retryable: false,
    context: 'openrouter',
  });

const NOTHING: Price = { input: 0, output: 0 };

const costsNothing = (price: Price | null): boolean => price?.input === 0 && price.output === 0;

function highestPrice(limitUsd: number | null, price: Price | null): Price | undefined {
  if (limitUsd === 0 || costsNothing(price)) return NOTHING;
  return limitUsd === null ? undefined : (price ?? undefined);
}

/** Output tokens that the limit still pays for after the input; -1 when nothing is left. */
function affordableOutput(limitUsd: number, spent: number, price: Price | null, input: number) {
  // Without a fixed price only the money already spent can be compared.
  if (!price) return spent > 0 && spent >= limitUsd ? -1 : Infinity;
  const rest = (limitUsd - spent) * 1_000_000 - price.input * input;
  if (rest < 0) return -1;
  return price.output ? Math.floor(rest / price.output) : Infinity;
}

/** The largest answer the limit still pays for. Throws when that is less than `output`. */
function answerWithin(
  limitUsd: number,
  spent: number,
  price: Price | null,
  { input, output }: { input: number; output: number },
): number | undefined {
  if (limitUsd === 0 && !price) throw priceUnknown();
  const affordable = affordableOutput(limitUsd, spent, price, input);
  if (affordable < output) throw limitReached(limitUsd);
  return affordable < LONGEST_ANSWER_TOKENS ? affordable : undefined;
}

export function createRunMeter(limitUsd: number | null, price: Price | null): RunMeter {
  const models = new Set<string>();
  let costUsd: number | undefined;
  return {
    maxPrice: highestPrice(limitUsd, price),
    record(answer) {
      if (answer.model) models.add(answer.model);
      if (answer.costUsd !== undefined) costUsd = (costUsd ?? 0) + answer.costUsd;
    },
    hasAnswers: () => models.size > 0 || costUsd !== undefined,
    usage: () => ({ models: [...models], ...(costUsd === undefined ? {} : { costUsd }) }),
    allow: (tokens) =>
      limitUsd === null ? undefined : answerWithin(limitUsd, costUsd ?? 0, price, tokens),
  };
}
