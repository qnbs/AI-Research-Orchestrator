import { describe, expect, it } from 'vitest';
import { openRouterSettings, stricterOpenRouterSettings } from './openRouterPolicy';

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

describe('stricterOpenRouterSettings', () => {
  it('never lifts a protection through an import', () => {
    const before = { dataCollection: 'deny', zdr: true, maxRunUsd: 0.5 };
    expect(
      stricterOpenRouterSettings(before, { dataCollection: 'allow', zdr: false, maxRunUsd: 9 }),
    ).toEqual(before);
    expect(stricterOpenRouterSettings(before, { maxRunUsd: null }).maxRunUsd).toBe(0.5);
  });

  it('takes over stricter values', () => {
    const before = { dataCollection: 'allow', zdr: false, maxRunUsd: null };
    const imported = { dataCollection: 'deny', zdr: true, maxRunUsd: 0 };
    expect(stricterOpenRouterSettings(before, imported)).toEqual(imported);
  });
});
