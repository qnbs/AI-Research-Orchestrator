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

  it('fits longer text into the box and keeps a joined emoji in full size', () => {
    const text = (symbol: string) =>
      render(<CollectionSymbol symbol={symbol} className="h-11 w-11" />).container.querySelector(
        'text',
      );
    const long = text('constructor');
    expect(long).toHaveAttribute('textLength', '22');
    expect(long).toHaveAttribute('lengthAdjust', 'spacingAndGlyphs');
    expect(Number(long?.getAttribute('font-size'))).toBeLessThan(4);
    expect(text('👩‍🔬')).toHaveAttribute('font-size', '19');
  });
});
