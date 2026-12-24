/** Shared Agent Debugger constants. */
import type React from 'react';
import type { AgentStatus } from '../../types';
import { BookOpenIcon } from '../icons/BookOpenIcon';
import { DocumentIcon } from '../icons/DocumentIcon';
import { ListViewIcon } from '../icons/ListViewIcon';
import { SearchIcon } from '../icons/SearchIcon';
import { SparklesIcon } from '../icons/SparklesIcon';
import { TelescopeIcon } from '../icons/TelescopeIcon';

/** Reference budget = Gemini Flash recommended session limit */
export const TOKEN_BUDGET = 1_000_000;

type SvgIcon = React.FC<React.SVGProps<SVGSVGElement>>;

/** The icons of the agents, the same in the pipeline cards and in the debugger. */
export const AGENT_ICONS: Partial<Record<string, SvgIcon>> = {
  QueryGenerator: SearchIcon,
  PubMedFetcher: BookOpenIcon,
  PreprintFetcher: DocumentIcon,
  Ranker: ListViewIcon,
  Synthesizer: SparklesIcon,
  ResearchAnalyst: TelescopeIcon,
};

export const STATUS_RING: Record<AgentStatus, string> = {
  idle: 'bg-border/60',
  running: 'bg-brand-accent/20 ring-2 ring-brand-accent/60',
  done: 'bg-accent-green/15 ring-1 ring-accent-green/40',
  error: 'bg-danger/15 ring-1 ring-danger/40',
  skipped: 'bg-accent-amber/10 ring-1 ring-accent-amber/30',
};

export const STATUS_TEXT: Record<AgentStatus, string> = {
  idle: 'text-text-secondary',
  running: 'text-brand-accent',
  done: 'text-accent-green',
  error: 'text-danger',
  skipped: 'text-accent-amber',
};
