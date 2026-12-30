import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Notification } from './Notification';

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));

const show = (position: 'bottom-right' | 'top-left', type: 'success' | 'error' = 'error') => {
  render(
    <Notification
      message="Nothing was stored."
      type={type}
      onClose={() => undefined}
      position={position}
      duration={4000}
    />,
  );
  return screen.getByRole('status');
};

describe('Notification', () => {
  it('has a solid background, so that nothing shines through the message', () => {
    const notice = show('bottom-right');
    expect(notice).toHaveClass('bg-surface', 'border-danger');
    expect(notice.className).not.toMatch(/bg-(danger|success)\/10/);
    expect(screen.getByText('Nothing was stored.')).toHaveClass('text-text-primary');
  });

  it('stays above the bottom navigation and inside the screen on phones', () => {
    const notice = show('bottom-right', 'success');
    expect(notice.className).toContain('bottom-[calc(4.75rem+env(safe-area-inset-bottom))]');
    expect(notice).toHaveClass('inset-x-4', 'md:inset-x-auto', 'md:right-5');
  });

  it('keeps the position that was chosen for larger screens', () => {
    expect(show('top-left')).toHaveClass('top-5', 'md:left-5');
  });
});
