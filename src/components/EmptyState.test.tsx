import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('shows the microscope mark above the text', () => {
    const { container } = render(<EmptyState title="Nothing here" message="Start a search." />);
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(container.querySelector('svg circle[cx="68"]')).not.toBeNull();
  });
});
