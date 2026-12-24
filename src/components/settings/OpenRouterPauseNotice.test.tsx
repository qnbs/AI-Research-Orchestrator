import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OPENROUTER_PAUSE_MS,
  openRouterBreaker,
  openRouterPausedUntil,
  reloadOpenRouterPauseForTests,
  resumeOpenRouter,
} from '../../services/providers/openrouterPause';
import { OpenRouterPauseNotice } from './OpenRouterPauseNotice';

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));

const pause = () => {
  for (let i = 0; i < 4; i += 1) openRouterBreaker().recordFailure();
};

describe('OpenRouterPauseNotice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // The breaker keeps the clock it was created with.
    reloadOpenRouterPauseForTests();
  });
  afterEach(() => {
    resumeOpenRouter();
    vi.useRealTimers();
  });

  it('is empty without a pause', () => {
    const { container } = render(<OpenRouterPauseNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it('appears when a pause starts while it is open', () => {
    render(<OpenRouterPauseNotice />);
    act(pause);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('ends the pause by hand', () => {
    pause();
    render(<OpenRouterPauseNotice />);
    fireEvent.click(screen.getByRole('button', { name: 'settings.openrouter.resume' }));
    expect(openRouterPausedUntil()).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('disappears when the pause is over', () => {
    pause();
    render(<OpenRouterPauseNotice />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(OPENROUTER_PAUSE_MS));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
