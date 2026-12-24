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

/** The icon of a collection. An unknown symbol, as from an imported file, is shown as it is. */
export const CollectionSymbol: React.FC<{ symbol: string; className: string }> = ({
  symbol,
  className,
}) => {
  const Icon = SYMBOLS[symbol];
  return Icon ? <Icon className={className} aria-hidden="true" /> : <span>{symbol}</span>;
};
