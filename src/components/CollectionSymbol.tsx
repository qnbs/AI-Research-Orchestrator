import React from 'react';
import { AppLogo } from './AppLogo';
import { BoltIcon } from './icons/BoltIcon';
import { BookOpenIcon } from './icons/BookOpenIcon';
import { BrainIcon } from './icons/BrainIcon';
import { ChartBarIcon } from './icons/ChartBarIcon';
import { DnaIcon } from './icons/DnaIcon';
import { LightBulbIcon } from './icons/LightBulbIcon';
import { StarIcon } from './icons/StarIcon';
import { TargetIcon } from './icons/TargetIcon';
import { TelescopeIcon } from './icons/TelescopeIcon';

/** Collections store their symbol as an emoji. The stored value stays; only its display is an icon. */
const SYMBOLS: Partial<Record<string, React.FC<React.SVGProps<SVGSVGElement>>>> = {
  '📚': BookOpenIcon,
  '🔬': AppLogo,
  '🧠': BrainIcon,
  '⚡': BoltIcon,
  '🌟': StarIcon,
  '🔭': TelescopeIcon,
  '🧬': DnaIcon,
  '💡': LightBulbIcon,
  '🎯': TargetIcon,
  '📊': ChartBarIcon,
};

const BOX = 24;

/** One character fills the box; longer text from an imported file is squeezed into it. */
const fittingText = (text: string): React.SVGProps<SVGTextElement> => {
  const characters = [...new Intl.Segmenter().segment(text)].length;
  if (characters <= 1) return { fontSize: 19 };
  return {
    fontSize: Math.min(19, 36 / characters),
    textLength: BOX - 2,
    lengthAdjust: 'spacingAndGlyphs',
  };
};

/** The icon of a collection. An unknown symbol, as from an imported file, is shown as it is. */
export const CollectionSymbol: React.FC<{ symbol: string; className: string }> = ({
  symbol,
  className,
}) => {
  // Own entries only: a file may name anything, also `constructor`.
  const Icon = Object.hasOwn(SYMBOLS, symbol) ? SYMBOLS[symbol] : undefined;
  if (Icon) return <Icon className={className} aria-hidden="true" />;
  return (
    <svg viewBox={`0 0 ${BOX} ${BOX}`} className={className} aria-hidden="true">
      <text
        x="12"
        y="12"
        textAnchor="middle"
        dominantBaseline="central"
        fill="currentColor"
        {...fittingText(symbol)}
      >
        {symbol}
      </text>
    </svg>
  );
};
