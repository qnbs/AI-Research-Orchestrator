import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RunError } from './RunError';

const ai = vi.hoisted(() => ({ provider: 'openrouter' }));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: { ai } }) }));
vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));

describe('RunError', () => {
  it('leads to the settings when OpenRouter is used', () => {
    ai.provider = 'openrouter';
    render(<RunError message="The model is gone." />);
    expect(screen.getByText('The model is gone.')).toBeVisible();
    expect(screen.getByRole('link')).toHaveAttribute('href', '#settings');
  });

  it('shows only the message for other providers', () => {
    ai.provider = 'gemini';
    render(<RunError message="Offline." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Offline.');
    expect(screen.queryByRole('link')).toBeNull();
  });
});
