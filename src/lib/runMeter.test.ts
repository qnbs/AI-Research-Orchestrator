import { describe, expect, it } from 'vitest';
import { createRunMeter } from './runMeter';

const PRICE = { input: 1, output: 10 };

describe('createRunMeter', () => {
  it('lists each answering model once and adds up reported costs', () => {
    const meter = createRunMeter(null, null);
    expect(meter.usage()).toEqual({ models: [] });
    meter.record({ model: 'a/b' });
    meter.record({ model: 'a/b', costUsd: 0.1 });
    meter.record({ model: 'c/d', costUsd: 0.2 });
    expect(meter.usage().models).toEqual(['a/b', 'c/d']);
    expect(meter.usage().costUsd).toBeCloseTo(0.3);
  });

  it('allows everything without a limit', () => {
    expect(createRunMeter(null, PRICE).allow({ input: 1e9, output: 1e9 })).toBeUndefined();
  });

  it('caps the answer at what the rest of the limit pays for', () => {
    const meter = createRunMeter(0.1, PRICE);
    // 0.1 - 0.01 for the input leaves 0.09, that is 9,000 output tokens.
    expect(meter.allow({ input: 10_000, output: 1_000 })).toBe(9_000);
  });

  it('always sends a cap with a limit, but none that the model cannot answer', () => {
    // 0.33 - 0.01 for the input leaves exactly 32,000 output tokens; more must not be written.
    expect(createRunMeter(0.33, PRICE).allow({ input: 10_000, output: 1_000 })).toBe(32_000);
    expect(createRunMeter(100, PRICE).allow({ input: 10_000, output: 1_000 })).toBe(32_000);
    // OpenRouter asks only providers that support an answer of this length.
    const short = createRunMeter(100, PRICE, (input) => 9_192 - input);
    expect(short.allow({ input: 1_000, output: 1_000 })).toBe(8_192);
    // The rest of a cheap run may be less than the model could write.
    expect(createRunMeter(0.05, PRICE, () => 8_192).allow({ input: 0, output: 1_000 })).toBe(5_000);
    // A model with short answers gets a short cap, or no provider would take the request.
    expect(createRunMeter(100, PRICE, () => 600).allow({ input: 0, output: 1_000 })).toBe(600);
    // No room at all can only be a wrong estimate or list: OpenRouter decides.
    expect(createRunMeter(100, PRICE, () => -5).allow({ input: 0, output: 1_000 })).toBe(1_000);
  });

  it('stops before a step that costs too much, also after earlier steps', () => {
    const meter = createRunMeter(0.1, PRICE);
    expect(() => meter.allow({ input: 200_000, output: 1 })).toThrow('cost limit');
    meter.record({ costUsd: 0.095 });
    expect(() => meter.allow({ input: 1_000, output: 1_000 })).toThrow('cost limit');
  });

  it('lets free models run with a limit of zero', () => {
    const meter = createRunMeter(0, { input: 0, output: 0 });
    expect(meter.allow({ input: 1e6, output: 1e4 })).toBeUndefined();
  });

  it('compares only the money spent when the price varies', () => {
    const meter = createRunMeter(0.1, null);
    expect(meter.allow({ input: 1e6, output: 1e6 })).toBeUndefined();
    meter.record({ costUsd: 0.1 });
    expect(() => meter.allow({ input: 1, output: 1 })).toThrow('cost limit');
  });

  it('refuses to start with a limit of zero when the price is unknown', () => {
    expect(() => createRunMeter(0, null).allow({ input: 1, output: 1 })).toThrow('price');
  });

  it('asks for no higher price than the one it calculates with', () => {
    expect(createRunMeter(0.1, PRICE).maxPrice).toEqual(PRICE);
    expect(createRunMeter(0, PRICE).maxPrice).toEqual({ input: 0, output: 0 });
    expect(createRunMeter(0, null).maxPrice).toEqual({ input: 0, output: 0 });
    expect(createRunMeter(0.1, null).maxPrice).toBeUndefined();
    expect(createRunMeter(null, PRICE).maxPrice).toBeUndefined();
  });
});
