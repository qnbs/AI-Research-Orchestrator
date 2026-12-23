import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('names the view with one top heading and describes it', () => {
    render(<PageHeader title="History" description="All your reports" />);
    expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeVisible();
    expect(screen.getByText('All your reports')).toBeVisible();
  });

  it('leaves no empty paragraph without a description', () => {
    const { container } = render(<PageHeader title="Library" />);
    expect(container.querySelector('p')).toBeNull();
  });
});
