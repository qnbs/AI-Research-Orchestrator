import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmationModal } from './ConfirmationModal';

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('ConfirmationModal', () => {
  it.each([
    [undefined, 'text-danger', 'bg-danger'],
    ['accent' as const, 'text-brand-accent', 'bg-brand-accent'],
  ])('colors title and button alike for tone %s', (tone, titleClass, buttonClass) => {
    render(
      <ConfirmationModal
        title="Export"
        message="Message"
        confirmText="Confirm"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        tone={tone}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Export' })).toHaveClass(titleClass);
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveClass(buttonClass);
  });
});
