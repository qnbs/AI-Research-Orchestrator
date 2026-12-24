import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CollectionSymbol } from './CollectionSymbol';

describe('CollectionSymbol', () => {
  it.each(['📚', '🔬', '🧠', '⚡', '🌟', '🔭', '🧬', '💡', '🎯', '📊'])(
    'draws an icon for the stored symbol %s',
    (symbol) => {
      const { container } = render(<CollectionSymbol symbol={symbol} className="h-5 w-5" />);
      expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(container).toHaveTextContent('');
    },
  );

  it('shows an unknown symbol as it is', () => {
    const { container } = render(<CollectionSymbol symbol="🦠" className="h-5 w-5" />);
    expect(container).toHaveTextContent('🦠');
  });
});
