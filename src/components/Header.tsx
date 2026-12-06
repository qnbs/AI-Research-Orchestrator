import React, { useState, useRef, useEffect, memo } from 'react';
import { DocumentIcon } from './icons/DocumentIcon';
import { DatabaseIcon } from './icons/DatabaseIcon';
import { CogIcon } from './icons/CogIcon';
import { QuestionMarkCircleIcon } from './icons/QuestionMarkCircleIcon';
import { ChartBarIcon } from './icons/ChartBarIcon';
import { HistoryIcon } from './icons/HistoryIcon';
import { BeakerIcon } from './icons/BeakerIcon';
import { AuthorIcon } from './icons/AuthorIcon';
import { SunIcon } from './icons/SunIcon';
import { MoonIcon } from './icons/MoonIcon';
import { useUI } from '../contexts/UIContext';
import { useSettings } from '../contexts/SettingsContext';
import type { View } from '../contexts/UIContext';
import { DocumentPlusIcon } from './icons/DocumentPlusIcon';
import { SearchIcon } from './icons/SearchIcon';
import { EllipsisHorizontalIcon } from './icons/EllipsisHorizontalIcon';
import { BookOpenIcon } from './icons/BookOpenIcon';
import { AppBrandMark } from './AppBrandMark';
import { useTranslation } from '../hooks/useTranslation';
import { GlobeAltIcon } from './icons/GlobeAltIcon';
import { AgentDebuggerToggle } from './agentDebugger/AgentDebuggerToggle';
import { InferenceModeBadge } from './InferenceModeBadge';
import { HeaderNavButton } from './HeaderNavButton';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { cycleTheme, selectCurrentTheme } from '../store/slices/themeSlice';
import { captureModalReturnFocus } from '../lib/modalReturnFocus';
import { isDeveloperToolsEnabled } from '../store/slices/settingsSlice';

interface HeaderProps {
  onViewChange: (view: View) => void;
  currentView: View;
  knowledgeBaseArticleCount: number;
  hasReports: boolean;
  isResearching: boolean;
  onQuickAdd: () => void;
}

interface DesktopOverflowMenuProps {
  currentView: View;
  hasReports: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onSelectView: (view: View) => void;
  reportHint: string | undefined;
  reportHintId: string;
  menuId: string;
  containerRef: React.RefObject<HTMLDivElement | null>;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const DesktopOverflowMenu: React.FC<DesktopOverflowMenuProps> = ({
  currentView,
  hasReports,
  isOpen,
  onToggle,
  onSelectView,
  reportHint,
  reportHintId,
  menuId,
  containerRef,
  triggerRef,
  t,
}) => {
  const overflowItems: ReadonlyArray<{
    view: View;
    label: string;
    muted: boolean;
    below2xlOnly: boolean;
  }> = [
    { view: 'authors', label: t('nav.authors'), muted: false, below2xlOnly: true },
    { view: 'journals', label: t('nav.journals'), muted: false, below2xlOnly: true },
    { view: 'collections', label: t('nav.collections'), muted: false, below2xlOnly: false },
    { view: 'dashboard', label: t('nav.dashboard'), muted: !hasReports, below2xlOnly: false },
    { view: 'history', label: t('nav.history'), muted: !hasReports, below2xlOnly: false },
  ];

  const isAlwaysInMore = ['collections', 'dashboard', 'history'].includes(currentView);
  const isBelow2xlInMore = ['authors', 'journals'].includes(currentView);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <HeaderNavButton
        onClick={onToggle}
        isActive={isAlwaysInMore}
        ariaLabel={t('nav.overflow')}
        ariaExpanded={isOpen}
        ariaControls={menuId}
        buttonRef={triggerRef}
        className={
          isBelow2xlInMore
            ? 'max-2xl:text-brand-accent max-2xl:bg-brand-accent/10 max-2xl:border-brand-accent/25 max-2xl:shadow-glow'
            : ''
        }
      >
        <EllipsisHorizontalIcon className="h-4 w-4 mr-1.5 shrink-0" />
        {t('nav.more')}
      </HeaderNavButton>
      {isOpen && (
        <div
          id={menuId}
          className="absolute right-0 mt-2 w-56 bg-background border border-border rounded-xl shadow-2xl z-50 overflow-hidden"
        >
          {overflowItems.map(({ view, label, muted, below2xlOnly }) => (
            <button
              key={view}
              type="button"
              title={muted ? reportHint : undefined}
              aria-describedby={muted ? reportHintId : undefined}
              aria-current={currentView === view ? 'page' : undefined}
              onClick={() => onSelectView(view)}
              className={`w-full text-left px-4 py-3 text-sm hover:bg-surface-hover focus-ring-aa border-b border-border/50 last:border-b-0 ${below2xlOnly ? '2xl:hidden' : ''} ${currentView === view ? 'text-brand-accent font-medium bg-brand-accent/10' : ''} ${muted ? 'opacity-60' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface MobileOverflowMenuProps {
  hasReports: boolean;
  isSettingsDirty: boolean;
  isMenuOpen: boolean;
  currentTheme: string;
  themeIcon: React.ReactNode;
  reportHint: string | undefined;
  reportHintId: string;
  menuId: string;
  menuRef: React.RefObject<HTMLDivElement | null>;
  menuTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onViewChange: (view: View) => void;
  onToggleMenu: () => void;
  onMenuSelect: (action: () => void) => void;
  onOpenCommandPaletteFromMenu: (target: HTMLElement | null) => void;
  onToggleTheme: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const MobileOverflowMenu: React.FC<MobileOverflowMenuProps> = ({
  hasReports,
  isSettingsDirty,
  isMenuOpen,
  currentTheme,
  themeIcon,
  reportHint,
  reportHintId,
  menuId,
  menuRef,
  menuTriggerRef,
  onViewChange,
  onToggleMenu,
  onMenuSelect,
  onOpenCommandPaletteFromMenu,
  onToggleTheme,
  t,
}) => {
  const themeMenuLabel =
    currentTheme === 'dark'
      ? t('chrome.theme.menu_light')
      : currentTheme === 'matrix'
        ? t('chrome.theme.menu_dark')
        : t('chrome.theme.menu_matrix');

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={menuTriggerRef}
        type="button"
        onClick={onToggleMenu}
        className="p-2 text-text-secondary hover:text-text-primary rounded-full hover:bg-surface-hover focus-ring-aa touch-target-aa"
        aria-label={t('chrome.aria.more_options')}
        aria-expanded={isMenuOpen}
        aria-controls={menuId}
      >
        <EllipsisHorizontalIcon className="h-6 w-6" />
      </button>
      {isMenuOpen && (
        <div
          id={menuId}
          className="absolute right-0 mt-2 w-56 bg-background border border-border rounded-xl shadow-2xl z-50 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => onMenuSelect(() => onOpenCommandPaletteFromMenu(menuTriggerRef.current))}
            className="w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover focus-ring-aa border-b border-border/50"
          >
            <SearchIcon className="h-5 w-5" /> {t('nav.search_commands')}
          </button>
          <button
            type="button"
            title={!hasReports ? reportHint : undefined}
            aria-describedby={!hasReports ? reportHintId : undefined}
            onClick={() => onMenuSelect(() => onViewChange('dashboard'))}
            className={`w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover focus-ring-aa border-b border-border/50 ${!hasReports ? 'opacity-60' : ''}`}
          >
            <ChartBarIcon className="h-5 w-5" /> {t('nav.dashboard')}
          </button>
          <button
            type="button"
            title={!hasReports ? reportHint : undefined}
            aria-describedby={!hasReports ? reportHintId : undefined}
            onClick={() => onMenuSelect(() => onViewChange('history'))}
            className={`w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover focus-ring-aa border-b border-border/50 ${!hasReports ? 'opacity-60' : ''}`}
          >
            <HistoryIcon className="h-5 w-5" /> {t('nav.history')}
          </button>
          <button
            type="button"
            onClick={() => onMenuSelect(() => onViewChange('settings'))}
            className="w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover border-b border-border/50"
          >
            <CogIcon className={`h-5 w-5 ${isSettingsDirty ? 'text-accent-amber' : ''}`} />{' '}
            {t('nav.settings')}
          </button>
          <button
            type="button"
            onClick={() => onMenuSelect(() => onViewChange('help'))}
            className="w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover border-b border-border/50"
          >
            <QuestionMarkCircleIcon className="h-5 w-5" /> {t('nav.help')}
          </button>
          <button
            type="button"
            onClick={() => onMenuSelect(onToggleTheme)}
            className="w-full text-left flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface-hover"
          >
            {themeIcon}
            <span>{themeMenuLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface MobileHeaderBarProps extends MobileOverflowMenuProps {
  title: string;
  showDeveloperTools: boolean;
  lang: string;
  onToggleLanguage: () => void;
  onOpenCommandPalette: (event: React.MouseEvent<HTMLElement>) => void;
  onQuickAdd: () => void;
}

const MobileHeaderBar: React.FC<MobileHeaderBarProps> = ({
  title,
  showDeveloperTools,
  lang,
  onToggleLanguage,
  onOpenCommandPalette,
  onQuickAdd,
  ...menuProps
}) => (
  <div className="md:hidden py-1.5">
    <div className="flex items-center justify-between gap-1 min-h-12">
      <button
        type="button"
        onClick={() => menuProps.onViewChange('home')}
        className="flex items-center gap-2 min-w-0 flex-1 focus-ring-aa rounded-md touch-target-aa"
        aria-label={menuProps.t('chrome.aria.go_home')}
      >
        <AppBrandMark size="sm" idPrefix="mobile-header-logo" className="shrink-0" aria-hidden />
        <span className="font-bold text-base sm:text-lg text-text-primary truncate brand-gradient-text">
          {title}
        </span>
      </button>
      <div className="flex items-center gap-0.5 shrink-0">
        {showDeveloperTools && <AgentDebuggerToggle />}
        <button
          type="button"
          onClick={onToggleLanguage}
          className="p-2 text-text-secondary font-bold text-xs focus-ring-aa touch-target-aa rounded-full"
          aria-label={menuProps.t('chrome.aria.language_switch', { current: lang.toUpperCase() })}
        >
          {lang.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="p-2 text-text-secondary hover:text-text-primary rounded-full hover:bg-surface-hover focus-ring-aa touch-target-aa"
          aria-label={menuProps.t('chrome.aria.search')}
        >
          <SearchIcon className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onQuickAdd}
          className="p-2 text-text-secondary hover:text-text-primary rounded-full hover:bg-surface-hover focus-ring-aa touch-target-aa"
          aria-label={menuProps.t('chrome.aria.quick_add')}
        >
          <DocumentPlusIcon className="h-5 w-5" />
        </button>
        <MobileOverflowMenu {...menuProps} />
      </div>
    </div>
    <div className="flex items-center pb-0.5">
      <InferenceModeBadge className="max-w-full text-[11px] px-2 py-0.5" />
    </div>
  </div>
);

const HeaderComponent: React.FC<HeaderProps> = ({
  onViewChange,
  currentView,
  knowledgeBaseArticleCount,
  hasReports,
  isResearching,
  onQuickAdd,
}) => {
  const { settings, updateSettings } = useSettings();
  const { isSettingsDirty, setIsCommandPaletteOpen } = useUI();
  const { t, lang } = useTranslation();
  const dispatch = useAppDispatch();
  const currentTheme = useAppSelector(selectCurrentTheme);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const overflowTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  const openCommandPaletteForElement = (target: HTMLElement | null) => {
    captureModalReturnFocus(target);
    setIsCommandPaletteOpen(true);
  };

  const openCommandPalette = (event: React.MouseEvent<HTMLElement>) => {
    openCommandPaletteForElement(event.currentTarget);
  };

  const viewTitles: Record<View, string> = {
    home: t('nav.home'),
    orchestrator: t('nav.orchestrator'),
    research: t('nav.research'),
    authors: t('nav.authors'),
    journals: t('nav.journals'),
    knowledgeBase: t('nav.knowledgeBase'),
    dashboard: t('nav.dashboard'),
    history: t('nav.history'),
    settings: t('nav.settings'),
    help: t('nav.help'),
    collections: t('nav.collections'),
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setIsMobileMenuOpen(false);
      }
      if (overflowRef.current && !overflowRef.current.contains(event.target as Node)) {
        setIsOverflowOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isOverflowOpen) {
        setIsOverflowOpen(false);
        overflowTriggerRef.current?.focus();
      }
      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
        mobileMenuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOverflowOpen, isMobileMenuOpen]);

  const handleMobileMenuSelect = (action: () => void) => {
    action();
    setIsMobileMenuOpen(false);
  };

  const toggleTheme = () => dispatch(cycleTheme());
  const themeIcon =
    currentTheme === 'dark' ? (
      <SunIcon className="h-5 w-5 text-accent-amber" />
    ) : currentTheme === 'light' ? (
      <MoonIcon className="h-5 w-5 text-brand-accent" />
    ) : (
      <span
        className="text-[10px] font-mono font-semibold text-success tracking-wide"
        title={t('chrome.theme.matrix_title')}
      >
        MX
      </span>
    );
  const themeLabel =
    currentTheme === 'dark'
      ? t('chrome.theme.switch_light')
      : currentTheme === 'light'
        ? t('chrome.theme.switch_matrix')
        : t('chrome.theme.switch_dark');

  const toggleLanguage = () =>
    updateSettings((prev) => ({ ...prev, appLanguage: prev.appLanguage === 'en' ? 'de' : 'en' }));

  const displayCount = knowledgeBaseArticleCount > 999 ? '999+' : knowledgeBaseArticleCount;
  const reportHint = !hasReports ? t('nav.requires_report') : undefined;
  const reportHintId = 'header-report-hint';
  const overflowMenuId = 'header-overflow-menu';
  const mobileMoreMenuId = 'header-mobile-more-menu';
  const showDeveloperTools = isDeveloperToolsEnabled(settings);

  return (
    <header className="transition-all duration-300 border-b border-border bg-surface/70 backdrop-blur-xl shadow-sm">
      <h1 className="sr-only">{viewTitles[currentView]}</h1>
      {reportHint && (
        <span id={reportHintId} className="sr-only">
          {reportHint}
        </span>
      )}
      <div className="max-w-screen-2xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="hidden md:flex items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onViewChange('home')}
              className="flex items-center gap-2 focus-ring-aa rounded-md group shrink-0"
              aria-label={t('chrome.aria.go_home')}
              title={t('app.name')}
            >
              <AppBrandMark
                size="sm"
                idPrefix="header-logo"
                className="drop-shadow-lg"
                aria-hidden
              />
              <span className="hidden 2xl:inline font-bold text-base tracking-tight text-text-primary whitespace-nowrap">
                {t('app.name')}
              </span>
            </button>
            <InferenceModeBadge />
          </div>
          <nav
            className="flex items-center gap-0.5 p-1 rounded-xl border border-border bg-surface/40 backdrop-blur-md shadow-inner min-w-0"
            aria-label={t('chrome.aria.main_nav')}
          >
            <div className="flex items-center gap-0.5 overflow-x-auto min-w-0 p-1 -m-1">
              <HeaderNavButton
                onClick={() => onViewChange('orchestrator')}
                isActive={currentView === 'orchestrator'}
                className="relative"
              >
                {isResearching && (
                  <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                    <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-cyan opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-cyan" />
                  </span>
                )}
                <DocumentIcon className="h-4 w-4 mr-1.5 shrink-0" />
                {t('nav.orchestrator')}
              </HeaderNavButton>
              <HeaderNavButton
                onClick={() => onViewChange('research')}
                isActive={currentView === 'research'}
              >
                <BeakerIcon className="h-4 w-4 mr-1.5 shrink-0" />
                {t('nav.research')}
              </HeaderNavButton>
              <HeaderNavButton
                onClick={() => onViewChange('knowledgeBase')}
                isActive={currentView === 'knowledgeBase'}
                muted={!hasReports}
                title={reportHint}
                ariaDescribedBy={reportHint ? reportHintId : undefined}
              >
                <DatabaseIcon className="h-4 w-4 mr-1.5 shrink-0" />
                {t('nav.knowledgeBase')}{' '}
                <span className="ml-1.5 bg-background/80 border border-border text-text-primary text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {displayCount}
                </span>
              </HeaderNavButton>
              <HeaderNavButton
                onClick={() => onViewChange('authors')}
                isActive={currentView === 'authors'}
                className="hidden 2xl:flex"
              >
                <AuthorIcon className="h-4 w-4 mr-1.5 shrink-0" />
                {t('nav.authors')}
              </HeaderNavButton>
              <HeaderNavButton
                onClick={() => onViewChange('journals')}
                isActive={currentView === 'journals'}
                className="hidden 2xl:flex"
              >
                <BookOpenIcon className="h-4 w-4 mr-1.5 shrink-0" />
                {t('nav.journals')}
              </HeaderNavButton>
            </div>
            <DesktopOverflowMenu
              currentView={currentView}
              hasReports={hasReports}
              isOpen={isOverflowOpen}
              onToggle={() => setIsOverflowOpen((open) => !open)}
              onSelectView={(view) => {
                onViewChange(view);
                setIsOverflowOpen(false);
              }}
              reportHint={reportHint}
              reportHintId={reportHintId}
              menuId={overflowMenuId}
              containerRef={overflowRef}
              triggerRef={overflowTriggerRef}
              t={t}
            />
          </nav>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openCommandPalette}
              className="group flex items-center gap-1.5 px-2.5 py-2 text-sm text-text-secondary bg-input-bg border border-border rounded-lg hover:border-brand-accent/50 hover:text-text-primary focus-ring-aa touch-target-aa"
              aria-label={t('chrome.aria.open_command_palette')}
            >
              <SearchIcon className="h-4 w-4 shrink-0 group-hover:text-brand-accent transition-colors" />
              <span className="hidden 2xl:inline whitespace-nowrap">{t('chrome.aria.search')}</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-bold text-text-secondary bg-surface border border-border rounded">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={onQuickAdd}
              className="flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium text-brand-text-on-accent bg-gradient-to-r from-brand-primary to-brand-accent rounded-lg focus-ring-aa touch-target-aa"
              aria-label={t('chrome.aria.quick_add_article')}
              title={t('nav.quick_add')}
            >
              <DocumentPlusIcon className="h-4 w-4 shrink-0" />
              <span className="hidden 2xl:inline whitespace-nowrap">{t('nav.quick_add')}</span>
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover font-bold text-xs flex items-center gap-1 focus-ring-aa touch-target-aa"
              aria-label={t('chrome.aria.language_switch', { current: lang.toUpperCase() })}
            >
              <GlobeAltIcon className="h-4 w-4 shrink-0" />
              {lang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => onViewChange('settings')}
              className={`p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover relative focus-ring-aa touch-target-aa ${currentView === 'settings' ? 'bg-surface-hover text-text-primary' : ''}`}
              aria-label={t('chrome.aria.settings')}
            >
              <CogIcon className={`h-5 w-5 ${isSettingsDirty ? 'text-accent-amber' : ''}`} />
              {isSettingsDirty && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-accent-amber ring-2 ring-surface" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onViewChange('help')}
              className={`p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover focus-ring-aa touch-target-aa ${currentView === 'help' ? 'bg-surface-hover text-text-primary' : ''}`}
              aria-label={t('chrome.aria.help')}
            >
              <QuestionMarkCircleIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover focus-ring-aa touch-target-aa"
              aria-label={themeLabel}
            >
              {themeIcon}
            </button>
            {showDeveloperTools && <AgentDebuggerToggle />}
          </div>
        </div>

        <MobileHeaderBar
          title={viewTitles[currentView]}
          hasReports={hasReports}
          isSettingsDirty={isSettingsDirty}
          showDeveloperTools={showDeveloperTools}
          isMenuOpen={isMobileMenuOpen}
          lang={lang}
          currentTheme={currentTheme}
          themeIcon={themeIcon}
          reportHint={reportHint}
          reportHintId={reportHintId}
          menuId={mobileMoreMenuId}
          menuRef={mobileMenuRef}
          menuTriggerRef={mobileMenuTriggerRef}
          onViewChange={onViewChange}
          onToggleLanguage={toggleLanguage}
          onOpenCommandPalette={openCommandPalette}
          onQuickAdd={onQuickAdd}
          onToggleMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          onMenuSelect={handleMobileMenuSelect}
          onOpenCommandPaletteFromMenu={openCommandPaletteForElement}
          onToggleTheme={toggleTheme}
          t={t}
        />
      </div>
    </header>
  );
};

export const Header = memo(HeaderComponent);
