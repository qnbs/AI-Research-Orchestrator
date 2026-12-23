import React, { useState, useEffect, useMemo, useId, useRef } from 'react';
import { ChevronDownIcon } from './icons/ChevronDownIcon';
import { BookOpenIcon } from './icons/BookOpenIcon';
import { QuestionMarkCircleIcon } from './icons/QuestionMarkCircleIcon';
import { BookmarkIcon } from './icons/BookmarkIcon';
import { SearchIcon } from './icons/SearchIcon';
import { InfoIcon } from './icons/InfoIcon';
import { ChevronUpIcon } from './icons/ChevronUpIcon';
import { useTranslation } from '../hooks/useTranslation';
import {
  AboutSection,
  getFaqItems,
  getGlossaryItems,
  getGuideTopics,
  type HelpTopic,
} from './help/helpContent';

const sections = [
  { id: 'guide', icon: BookOpenIcon },
  { id: 'faq', icon: QuestionMarkCircleIcon },
  { id: 'glossary', icon: BookmarkIcon },
  { id: 'about', icon: InfoIcon },
] as const;
type HelpSection = (typeof sections)[number]['id'];
type SearchableHelpSection = Exclude<HelpSection, 'about'>;
const searchableSectionIds: readonly SearchableHelpSection[] = ['guide', 'faq', 'glossary'];
const topicsBySection: Record<
  SearchableHelpSection,
  (t: ReturnType<typeof useTranslation>['t']) => HelpTopic[]
> = {
  guide: getGuideTopics,
  faq: getFaqItems,
  glossary: getGlossaryItems,
};

export interface HelpSectionGroup {
  id: SearchableHelpSection;
  items: HelpTopic[];
}

interface AccordionItemProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

interface HelpViewProps {
  initialTab: string | null;
  onTabConsumed: () => void;
}

const AccordionItem: React.FC<AccordionItemProps> = ({ title, children, defaultOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const id = useId();
  const panelId = `panel-${id}`;
  const buttonId = `button-${id}`;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets on prop change; isOpen is also toggled independently by the user.
    setIsOpen(defaultOpen);
  }, [defaultOpen]);

  return (
    <div className="border-b border-border last:border-b-0">
      <h3>
        <button
          id={buttonId}
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="w-full flex justify-between items-center py-4 text-left text-lg font-semibold text-text-primary hover:bg-surface-hover focus-ring-aa transition-colors"
        >
          <span>{title}</span>
          <ChevronDownIcon
            className={`h-6 w-6 transform transition-transform text-text-secondary ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>

      <div
        id={panelId}
        role="region"
        inert={!isOpen}
        aria-labelledby={buttonId}
        className={`grid transition-all duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="overflow-hidden">
          <div className="pb-4 pr-4 pl-2 text-text-secondary/90 leading-relaxed prose prose-sm prose-invert max-w-none">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

const TopicSection: React.FC<{ items: HelpTopic[]; searchTerm: string; emptyMessage?: string }> = ({
  items,
  searchTerm,
  emptyMessage,
}) => {
  return (
    <div>
      {items.map((topic) => (
        <AccordionItem key={topic.title} title={topic.title} defaultOpen={!!searchTerm}>
          {topic.content}
        </AccordionItem>
      ))}
      {items.length === 0 && emptyMessage && (
        <div className="text-center py-8">
          <p className="text-lg text-text-primary">{emptyMessage}</p>
        </div>
      )}
    </div>
  );
};

const SearchResultsSection: React.FC<{
  groups: HelpSectionGroup[];
  searchTerm: string;
  getSectionLabel: (id: SearchableHelpSection) => string;
  emptyMessage: string;
}> = ({ groups, searchTerm, getSectionLabel, emptyMessage }) => {
  if (groups.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-lg text-text-primary">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`help-search-group-${group.id}`}>
          <h2
            id={`help-search-group-${group.id}`}
            className="text-sm font-semibold uppercase tracking-wide text-text-secondary mb-2"
          >
            {getSectionLabel(group.id)}
          </h2>
          <TopicSection items={group.items} searchTerm={searchTerm} />
        </section>
      ))}
    </div>
  );
};

/** Pure text extraction from a React node tree, used to search rendered help content. */
export const getTextFromReactNode = (node: React.ReactNode): string => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node !== 'object') return String(node);
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getTextFromReactNode(node.props.children);
  }
  return React.Children.toArray(node).map(getTextFromReactNode).join('');
};

export const filterHelpTopics = (
  items: HelpTopic[],
  searchTerm: string,
  getText: (node: React.ReactNode) => string = getTextFromReactNode,
): HelpTopic[] => {
  const normalizedTerm = searchTerm.trim().toLowerCase();
  if (!normalizedTerm) return items;

  return items.filter((topic) =>
    [topic.title, topic.keywords ?? '', getText(topic.content)].some((value) =>
      value.toLowerCase().includes(normalizedTerm),
    ),
  );
};

export const filterHelpSections = (
  groups: readonly HelpSectionGroup[],
  searchTerm: string,
  getText: (node: React.ReactNode) => string = getTextFromReactNode,
): HelpSectionGroup[] => {
  const normalizedTerm = searchTerm.trim();
  if (!normalizedTerm) return [...groups];

  return groups
    .map((group) => ({
      id: group.id,
      items: filterHelpTopics(group.items, normalizedTerm, getText),
    }))
    .filter((group) => group.items.length > 0);
};

const resolveNextTabIndex = (currentIndex: number, key: string, total: number): number | null => {
  if (key === 'ArrowRight') return (currentIndex + 1) % total;
  if (key === 'ArrowLeft') return (currentIndex - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
};

const HelpView: React.FC<HelpViewProps> = ({ initialTab, onTabConsumed }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<HelpSection>(
    initialTab === 'about' || initialTab === 'faq' ? initialTab : 'guide',
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [showGoToTop, setShowGoToTop] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (initialTab) {
      onTabConsumed();
    }
  }, [initialTab, onTabConsumed]);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 300) {
        setShowGoToTop(true);
      } else {
        setShowGoToTop(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trimmedSearch = searchTerm.trim();
  const searchableSections = useMemo<HelpSectionGroup[]>(
    () => searchableSectionIds.map((id) => ({ id, items: topicsBySection[id](t) })),
    [t],
  );
  const searchResultGroups = useMemo(
    () => (trimmedSearch ? filterHelpSections(searchableSections, trimmedSearch) : []),
    [searchableSections, trimmedSearch],
  );
  const activeTopics = useMemo(
    () => searchableSections.find((group) => group.id === activeTab)?.items ?? [],
    [searchableSections, activeTab],
  );

  const selectTab = (tabId: HelpSection) => {
    setActiveTab(tabId);
    setSearchTerm('');
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = resolveNextTabIndex(index, event.key, sections.length);
    if (nextIndex === null) return;
    event.preventDefault();
    selectTab(sections[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="max-w-4xl mx-auto wrap-anywhere animate-fadeIn">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-text-primary">{t('help.title')}</h1>
        <p className="mt-2 text-lg text-text-secondary">{t('help.subtitle')}</p>
      </div>

      <div className="mb-8">
        <div className="relative">
          <SearchIcon
            className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label={t('help.search.placeholder')}
            placeholder={t('help.search.placeholder')}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="w-full bg-surface border border-border rounded-md py-2 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-accent"
          />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-lg shadow-lg">
        <div
          role="tablist"
          aria-label={t('help.title')}
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 border-b border-border p-2"
        >
          {sections.map((tab, index) => (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              id={`help-tab-${tab.id}`}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={trimmedSearch ? undefined : `help-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`touch-target-aa flex items-center justify-center gap-2 rounded-md px-2 py-2.5 text-sm font-medium focus-ring-aa motion-safe:transition-colors ${activeTab === tab.id ? 'bg-brand-accent text-brand-text-on-accent' : 'text-text-secondary hover:bg-surface-hover'}`}
            >
              <tab.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">{t(`help.tabs.${tab.id}`)}</span>
            </button>
          ))}
        </div>
        {trimmedSearch ? (
          <div role="region" aria-label={t('help.search.results_label')} className="p-4 sm:p-6">
            <SearchResultsSection
              groups={searchResultGroups}
              searchTerm={trimmedSearch}
              getSectionLabel={(id) => t(`help.tabs.${id}`)}
              emptyMessage={t('help.empty.search')}
            />
          </div>
        ) : (
          <div
            id={`help-panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`help-tab-${activeTab}`}
            className="p-4 sm:p-6"
          >
            {activeTab === 'about' ? (
              <AboutSection t={t} />
            ) : (
              <TopicSection
                items={activeTopics}
                searchTerm=""
                emptyMessage={t(`help.empty.${activeTab}`)}
              />
            )}
          </div>
        )}
      </div>
      {showGoToTop && (
        <button
          onClick={scrollToTop}
          aria-label={t('help.scroll_top')}
          className="fixed bottom-6 right-6 z-40 p-3 rounded-full bg-brand-accent text-brand-text-on-accent shadow-lg hover:bg-brand-accent/90 transition-all duration-300 animate-fadeIn"
        >
          <ChevronUpIcon className="h-6 w-6" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default HelpView;
