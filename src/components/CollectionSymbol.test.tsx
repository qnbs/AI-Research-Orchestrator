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

  it.each(['🦠', '__proto__', 'constructor'])(
    'shows the unknown symbol %s in the same size',
    (symbol) => {
      const { container } = render(<CollectionSymbol symbol={symbol} className="h-11 w-11" />);
      expect(container).toHaveTextContent(symbol);
      expect(container.querySelector('svg')).toHaveClass('h-11', 'w-11');
    },
  );
});
