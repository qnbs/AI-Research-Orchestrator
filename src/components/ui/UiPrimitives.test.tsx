import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { UiButton, UiIconButton } from './UiPrimitives';

describe('UiButton', () => {
  it('does not submit a form unless asked to', () => {
    render(
      <>
        <UiButton>Cancel</UiButton>
        <UiButton type="submit">Save</UiButton>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'submit');
  });

  it('blocks a second click while the action runs', () => {
    const onClick = vi.fn();
    render(
      <UiButton isBusy onClick={onClick}>
        Saving
      </UiButton>,
    );
    const button = screen.getByRole('button', { name: 'Saving' });
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('gives the element to a ref', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<UiButton ref={ref}>Open</UiButton>);
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Open' }));
  });
});

describe('UiIconButton', () => {
  it('is named by its label', () => {
    render(
      <UiIconButton label="Close">
        <svg aria-hidden="true" />
      </UiIconButton>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('title', 'Close');
  });

  it('fills a toggle only while it is on', () => {
    const { rerender } = render(<UiIconButton label="Grid" aria-pressed={false} />);
    const toggle = screen.getByRole('button', { name: 'Grid', pressed: false });
    expect(toggle).toHaveClass('aria-pressed:bg-brand-accent');
    rerender(<UiIconButton label="Grid" aria-pressed />);
    expect(screen.getByRole('button', { name: 'Grid', pressed: true })).toBe(toggle);
  });

  it('colors a button that deletes something', () => {
    render(<UiIconButton label="Delete" tone="danger" />);
    const button = screen.getByRole('button', { name: 'Delete' });
    expect(button).toHaveClass('text-danger');
    expect(button).not.toHaveClass('text-text-secondary');
  });
});
