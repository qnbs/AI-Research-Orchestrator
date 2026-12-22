import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ResearchBriefSummary } from './ResearchBriefSummary';
import type { ReportStatus, ResearchInput, ResearchReport } from '../types';

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    lang: 'en',
  }),
}));

const sampleInput: ResearchInput = {
  researchTopic: 'aspirin stroke prevention',
  dateRange: '5',
  articleTypes: ['Randomized Controlled Trial'],
  synthesisFocus: 'overview',
  maxArticlesToScan: 20,
  topNToSynthesize: 5,
  includeArxiv: true,
  educationalDemoMode: false,
};

describe('ResearchBriefSummary', () => {
  it('renders topic and status for an active run', () => {
    render(
      <ResearchBriefSummary
        input={sampleInput}
        reportStatus="generating"
        hasReport={false}
        isSaved={false}
        isProcessing
        onRetry={vi.fn()}
        onEdit={vi.fn()}
        onNewSearch={vi.fn()}
      />,
    );
    expect(screen.getByTestId('research-brief-summary')).toBeInTheDocument();
    expect(screen.getByText('aspirin stroke prevention')).toBeInTheDocument();
    expect(screen.getByText('orchestrator.brief.status.running')).toBeInTheDocument();
  });

  it('disables edit while processing', () => {
    const onEdit = vi.fn();
    render(
      <ResearchBriefSummary
        input={sampleInput}
        reportStatus="streaming"
        hasReport
        isSaved={false}
        isProcessing
        onRetry={vi.fn()}
        onEdit={onEdit}
        onNewSearch={vi.fn()}
      />,
    );
    const editBtn = screen.getByRole('button', { name: 'orchestrator.brief.edit' });
    expect(editBtn).toBeDisabled();
    fireEvent.click(editBtn);
    expect(onEdit).not.toHaveBeenCalled();
  });

  const renderFinished = (
    retrievalOutcome: ResearchReport['retrievalOutcome'],
    reportStatus: ReportStatus = 'done',
  ) => {
    const onRetry = vi.fn();
    render(
      <ResearchBriefSummary
        input={sampleInput}
        reportStatus={reportStatus}
        hasReport={reportStatus === 'done'}
        retrievalOutcome={retrievalOutcome}
        isSaved={reportStatus === 'done'}
        isProcessing={false}
        onRetry={onRetry}
        onEdit={vi.fn()}
        onNewSearch={vi.fn()}
      />,
    );
    return onRetry;
  };
  const retryButton = () => screen.queryByRole('button', { name: 'orchestrator.brief.retry' });

  it.each([
    ['retrieval_failed', 'retrieval_failed'],
    ['offline_without_demo', 'offline'],
  ] as const)('reports %s instead of a completed run and offers a retry', (outcome, status) => {
    const onRetry = renderFinished(outcome);
    expect(screen.getByRole('status')).toHaveTextContent(`orchestrator.brief.status.${status}`);
    const button = retryButton();
    expect(button).toBeInTheDocument();
    if (button) fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('offers a retry after a run that stopped with an error', () => {
    renderFinished(undefined, 'error');
    expect(screen.getByRole('status')).toHaveTextContent('orchestrator.brief.status.error');
    expect(retryButton()).toBeInTheDocument();
  });

  it('moves focus to the status line, because the retry button disappears', () => {
    renderFinished('retrieval_failed');
    const button = retryButton();
    button?.focus();
    if (button) fireEvent.click(button);
    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('reports a search without hits and does not offer the same search again', () => {
    renderFinished('zero_results');
    expect(screen.getByRole('status')).toHaveTextContent('orchestrator.brief.status.no_results');
    expect(retryButton()).not.toBeInTheDocument();
  });

  it.each(['ok', 'partial_failure', 'educational_demo', undefined] as const)(
    'reports %s with literature as complete',
    (outcome) => {
      renderFinished(outcome);
      expect(screen.getByRole('status')).toHaveTextContent(
        'orchestrator.brief.status.complete_saved',
      );
      expect(retryButton()).not.toBeInTheDocument();
    },
  );
});
