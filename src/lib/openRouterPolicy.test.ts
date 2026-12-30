import { describe, expect, it } from 'vitest';
import {
  chooseOpenRouterModel,
  openRouterSettings,
  stricterOpenRouterSettings,
} from './openRouterPolicy';

const STRICT = { dataCollection: 'deny', zdr: false, maxRunUsd: null };

describe('openRouterSettings', () => {
  it.each([undefined, {}, { dataCollection: 'ALLOW', zdr: 'yes', maxRunUsd: '5' }])(
    'reads %o as the strict default',
    (stored) => expect(openRouterSettings(stored)).toEqual(STRICT),
  );

  it.each([Number.NaN, -1, Infinity])('ignores the limit %s', (maxRunUsd) =>
    expect(openRouterSettings({ maxRunUsd }).maxRunUsd).toBeNull(),
  );
});

describe('chooseOpenRouterModel', () => {
  const free = { input: 0, output: 0 };

  it('remembers a model that costs nothing although its name does not say so', () => {
    const chosen = chooseOpenRouterModel({ zdr: true }, 'a/promo', free);
    expect(chosen).toEqual({ ...STRICT, zdr: true, freeModel: 'a/promo' });
    expect(openRouterSettings(chosen)).toEqual(chosen);
    // Choosing it again with a price accepts the price.
    expect(chooseOpenRouterModel(chosen, 'a/promo', { input: 0, output: 1 })).toEqual({
      ...STRICT,
      zdr: true,
    });
  });

  it.each([
    ['a/b:free', free],
    ['openrouter/free', free],
    ['a/paid', { input: 1, output: 2 }],
    ['a/router', null],
  ])('has nothing to remember about %s', (model, price) =>
    expect(chooseOpenRouterModel(undefined, model, price)).toEqual(STRICT),
  );

  it.each([7, '', null])('ignores the damaged value %j', (freeModel) =>
    expect(openRouterSettings({ freeModel })).toEqual(STRICT),
  );
});

describe('stricterOpenRouterSettings', () => {
  it('keeps a free choice, also one from the import', () => {
    const chosen = { freeModel: 'a/promo' };
    expect(stricterOpenRouterSettings(chosen, {}, 'a/promo').freeModel).toBe('a/promo');
    expect(stricterOpenRouterSettings({}, chosen, 'a/promo').freeModel).toBe('a/promo');
  });

  it('protects the model that is selected after the import', () => {
    const [mine, theirs] = [{ freeModel: 'a/mine' }, { freeModel: 'b/theirs' }];
    expect(stricterOpenRouterSettings(mine, theirs, 'a/mine').freeModel).toBe('a/mine');
    expect(stricterOpenRouterSettings(mine, theirs, 'b/theirs').freeModel).toBe('b/theirs');
    expect(stricterOpenRouterSettings(mine, theirs, 'c/other').freeModel).toBe('a/mine');
  });

  it('never lifts a protection through an import', () => {
    const before = { dataCollection: 'deny', zdr: true, maxRunUsd: 0.5 };
    expect(
      stricterOpenRouterSettings(
        before,
        { dataCollection: 'allow', zdr: false, maxRunUsd: 9 },
        'a/b',
      ),
    ).toEqual(before);
    expect(stricterOpenRouterSettings(before, { maxRunUsd: null }, 'a/b').maxRunUsd).toBe(0.5);
  });

  it('takes over stricter values', () => {
    const before = { dataCollection: 'allow', zdr: false, maxRunUsd: null };
    const imported = { dataCollection: 'deny', zdr: true, maxRunUsd: 0 };
    expect(stricterOpenRouterSettings(before, imported, 'a/b')).toEqual(imported);
  });
});
