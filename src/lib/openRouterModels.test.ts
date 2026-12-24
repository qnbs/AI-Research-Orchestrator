import { describe, expect, it } from 'vitest';
import {
  filterOpenRouterModels,
  freeAlternatives,
  parseOpenRouterModels,
  type ModelFilter,
} from './openRouterModels';

const entry = (id: string, prompt = '0', completion = '0', extra = {}) => ({
  id,
  name: id,
  context_length: 100_000,
  architecture: { output_modalities: ['text'] },
  pricing: { prompt, completion },
  supported_parameters: ['response_format', 'temperature', 'top_p'],
  ...extra,
});
const ALL: ModelFilter = {
  search: '',
  freeOnly: false,
  jsonOnly: false,
  minContext: 0,
  maxPrice: null,
};
const ids = (models: { id: string }[]) => models.map(({ id }) => id);

describe('parseOpenRouterModels', () => {
  it('reads prices per million tokens and keeps the needed parameters', () => {
    const [model] = parseOpenRouterModels({ data: [entry('a/b', '0.000002', '0.00001')] });
    expect(model.price?.input).toBeCloseTo(2);
    expect(model.price?.output).toBeCloseTo(10);
    expect(model.parameters).toEqual(['response_format', 'temperature']);
  });

  it.each([
    [
      ['max', 'high', 'low'],
      ['low', 'high'],
    ],
    [null, ['low', 'medium', 'high']],
    [undefined, undefined],
  ])('reads the thinking levels %o', (supported_efforts, expected) => {
    const model = entry('a/b', '0', '0', { reasoning: { supported_efforts } });
    expect(parseOpenRouterModels({ data: [model] })[0].efforts).toEqual(expected);
  });

  it('does not show the varying price of a router as a number', () => {
    expect(parseOpenRouterModels({ data: [entry('openrouter/auto', '-1', '-1')] })[0].price).toBe(
      null,
    );
  });

  it('leaves out broken entries, batch variants and models that also return images', () => {
    const body = {
      data: [
        null,
        { name: 'no id' },
        entry('a/b:batch'),
        entry('a/image', '0', '0', { architecture: { output_modalities: ['text', 'image'] } }),
        entry('a/b'),
      ],
    };
    expect(ids(parseOpenRouterModels(body))).toEqual(['a/b']);
    expect(parseOpenRouterModels('nonsense')).toEqual([]);
  });
});

describe('filterOpenRouterModels', () => {
  const models = parseOpenRouterModels({
    data: [
      entry('openrouter/auto', '-1', '-1'),
      entry('b/expensive', '0.000005', '0.00002'),
      entry('b/cheap', '0.0000001', '0.0000005', { context_length: 8_000 }),
      entry('openrouter/free'),
      entry('c/free-one:free'),
      entry('c/no-json:free', '0', '0', { supported_parameters: [] }),
    ],
  });

  it('puts fixed free models first and unknown prices last', () => {
    expect(ids(filterOpenRouterModels(models, { ...ALL, jsonOnly: true }))).toEqual([
      'c/free-one:free',
      'openrouter/free',
      'b/cheap',
      'b/expensive',
      'openrouter/auto',
    ]);
  });

  it.each<[Partial<ModelFilter>, string[]]>([
    [{ search: 'FREE one' }, ['c/free-one:free']],
    [{ freeOnly: true, jsonOnly: true }, ['c/free-one:free', 'openrouter/free']],
    [{ minContext: 50_000, search: 'b/' }, ['b/expensive']],
    [{ maxPrice: 1, search: 'b/' }, ['b/cheap']],
  ])('filters by %o', (change, expected) => {
    expect(ids(filterOpenRouterModels(models, { ...ALL, ...change }))).toEqual(expected);
  });

  it('does not call a model free that has a price', () => {
    const [priced] = parseOpenRouterModels({ data: [entry('x/y:free', '0', '0.000001')] });
    expect(filterOpenRouterModels([priced], { ...ALL, freeOnly: true })).toEqual([]);
  });

  it('offers fixed free models with JSON as alternatives, recommended ones first', () => {
    const more = parseOpenRouterModels({ data: [entry('z/new:free'), entry('~z/latest:free')] });
    expect(ids(freeAlternatives([...models, ...more], 'gone/x:free', ['z/new:free']))).toEqual([
      'z/new:free',
      'c/free-one:free',
    ]);
  });
});
