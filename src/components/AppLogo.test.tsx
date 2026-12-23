import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppLogo } from './AppLogo';
import { AppBrandMark } from './AppBrandMark';

describe('AppLogo', () => {
  it('renders an accessible SVG microscope mark', () => {
    render(<AppLogo aria-label="AI Research Orchestrator" />);
    expect(screen.getByRole('img', { name: 'AI Research Orchestrator' })).toBeInTheDocument();
  });
});

describe('AppBrandMark', () => {
  it('shows the named mark alone, without an emoji beside it', () => {
    const { container } = render(<AppBrandMark aria-label="Brand" />);
    expect(screen.getByRole('img', { name: 'Brand' })).toBeInTheDocument();
    expect(container.textContent).toBe('');
  });

  it('is hidden from assistive technology when it is decoration', () => {
    render(<AppBrandMark aria-hidden aria-label="Brand" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
