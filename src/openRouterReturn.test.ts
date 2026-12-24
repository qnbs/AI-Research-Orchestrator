import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  captureOpenRouterReturn,
  SIGN_IN_STORAGE_KEY,
  takeOpenRouterReturn,
} from './openRouterReturn';

const open = (address: string) => window.history.replaceState(null, '', address);
const address = () => window.location.pathname + window.location.search + window.location.hash;

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  takeOpenRouterReturn();
  open('/');
});

describe('captureOpenRouterReturn', () => {
  it('removes code and state from the address, also in the GitHub Pages subfolder', () => {
    open('/AI-Research-Orchestrator/?code=secret&state=abc&keep=1');
    captureOpenRouterReturn();
    expect(address()).toBe('/AI-Research-Orchestrator/?keep=1#settings');
    expect(takeOpenRouterReturn()).toEqual({ code: 'secret', state: 'abc' });
    expect(takeOpenRouterReturn()).toBeNull();
  });

  it('adds no history entry that still contains the code', () => {
    open('/?code=secret');
    const { length } = window.history;
    captureOpenRouterReturn();
    expect(window.history.length).toBe(length);
  });

  it('leaves every other address alone', () => {
    open('/?error=x#orchestrator');
    captureOpenRouterReturn();
    expect(address()).toBe('/?error=x#orchestrator');
    expect(takeOpenRouterReturn()).toBeNull();
  });

  it('notices a refusal while a sign-in is waiting', () => {
    sessionStorage.setItem(SIGN_IN_STORAGE_KEY, '{}');
    open('/?error=access_denied');
    captureOpenRouterReturn();
    expect(address()).toBe('/#settings');
    expect(takeOpenRouterReturn()).toEqual({ code: null, state: null });
  });
});
