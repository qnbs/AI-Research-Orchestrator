import React, { useState, useMemo, useCallback } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useKnowledgeBase } from '../../contexts/KnowledgeBaseContext';
import { useUI } from '../../contexts/UIContext';
import { KnowledgeBaseFilter, AggregatedArticle } from '../../types';
import { View } from '../../contexts/UIContext';
import { exportErrorUserMessage } from '../../lib/exportSafety';
import {
  exportKnowledgeBaseToPdf,
  exportToCsv,
  exportCitations,
} from '../../services/exportService';
import { useDebounce } from '../../hooks/useDebounce';
import { useTranslation } from '../../hooks/useTranslation';
import {
  areAllDisplayedSelected,
  filterAndSortKbArticles,
  KB_LIST_VIRTUAL_THRESHOLD,
  togglePageSelection,
} from '../../lib/knowledgeBaseVisibility';

export const useKnowledgeBaseLogic = (
  onViewChange: (view: View) => void,
  filter: KnowledgeBaseFilter,
  onFilterChange: (newFilter: Partial<KnowledgeBaseFilter>) => void,
  selectedPmids: string[],
  setSelectedPmids: React.Dispatch<React.SetStateAction<string[]>>,
  onAnalyzeJournal?: (journalName: string) => void,
) => {
  const { settings } = useSettings();
  const { knowledgeBase, uniqueArticles, deleteArticles } = useKnowledgeBase();
  const { setNotification } = useUI();
  const { t } = useTranslation();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>(settings.knowledgeBase.defaultView);
  const [sortOrder, setSortOrder] = useState<'relevance' | 'newest'>(
    settings.knowledgeBase.defaultSort,
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [articleInDetail, setArticleInDetail] = useState<AggregatedArticle | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState<'pdf' | 'csv' | 'bib' | 'ris' | null>(
    null,
  );
  const [isExporting, setIsExporting] = useState(false);

  const debouncedSearchTerm = useDebounce(filter.searchTerm, 300);

  const { topics, tags, articleTypes, journals } = useMemo(() => {
    const topics = [
      ...new Set(
        knowledgeBase
          .filter((e) => e.sourceType === 'research')
          .map((e) => e.input?.researchTopic || e.title),
      ),
    ];
    const tags = [...new Set(uniqueArticles.flatMap((a) => a.customTags || []))];
    const articleTypes = [...new Set(uniqueArticles.flatMap((a) => a.articleType || []))];
    const journals = [...new Set(uniqueArticles.map((a) => a.journal))];
    return { topics, tags, articleTypes, journals };
  }, [knowledgeBase, uniqueArticles]);

  const filteredArticles = useMemo(
    () => filterAndSortKbArticles(uniqueArticles, filter, debouncedSearchTerm, sortOrder),
    [uniqueArticles, filter, debouncedSearchTerm, sortOrder],
  );

  const articlesPerPage = settings.knowledgeBase.articlesPerPage;
  const totalPages = Math.ceil(filteredArticles.length / articlesPerPage);
  const paginatedArticles = filteredArticles.slice(
    (currentPage - 1) * articlesPerPage,
    currentPage * articlesPerPage,
  );
  const isVirtualizedList =
    viewMode === 'list' && filteredArticles.length >= KB_LIST_VIRTUAL_THRESHOLD;
  const displayedArticles = isVirtualizedList ? filteredArticles : paginatedArticles;
  const displayedPmids = useMemo(
    () => displayedArticles.map((article) => article.pmid),
    [displayedArticles],
  );
  const isPageAllSelected = useMemo(
    () => areAllDisplayedSelected(selectedPmids, displayedPmids),
    [selectedPmids, displayedPmids],
  );

  const handleSelect = useCallback(
    (pmid: string) => {
      setSelectedPmids((prev) =>
        prev.includes(pmid) ? prev.filter((id) => id !== pmid) : [...prev, pmid],
      );
    },
    [setSelectedPmids],
  );

  const handleSelectAll = useCallback(() => {
    if (displayedPmids.length === 0) return;
    setSelectedPmids((prev) => togglePageSelection(prev, displayedPmids));
  }, [displayedPmids, setSelectedPmids]);

  const handleDelete = useCallback(async () => {
    try {
      await deleteArticles(selectedPmids);
      setSelectedPmids([]);
    } catch {
      /* KnowledgeBaseContext reports the persistence failure; preserve selection. */
    } finally {
      setShowDeleteModal(false);
    }
  }, [deleteArticles, selectedPmids, setSelectedPmids]);

  const findRelatedInsights = useCallback(
    (pmid: string) =>
      knowledgeBase
        .flatMap((e) => (e.sourceType === 'research' ? e.report.aiGeneratedInsights || [] : []))
        .filter((i) => (i.supportingArticles || []).includes(pmid)),
    [knowledgeBase],
  );

  const handleConfirmExport = useCallback(() => {
    if (!showExportModal) return;
    setIsExporting(true);
    setTimeout(() => {
      try {
        const articlesToExport = uniqueArticles.filter((a) => selectedPmids.includes(a.pmid));
        if (articlesToExport.length === 0) {
          setNotification({
            id: Date.now(),
            message: t('kb.export.noneSelected'),
            type: 'error',
          });
          return;
        }
        switch (showExportModal) {
          case 'pdf':
            exportKnowledgeBaseToPdf(
              articlesToExport,
              t('kb.export.pdfTitle'),
              findRelatedInsights,
              settings.export.pdf,
            );
            break;
          case 'csv':
            exportToCsv(articlesToExport, 'kb_selection', settings.export.csv);
            break;
          case 'bib':
          case 'ris':
            exportCitations(articlesToExport, settings.export.citation, showExportModal);
            break;
        }
        setNotification({
          id: Date.now(),
          message: t('kb.export.success', {
            count: articlesToExport.length,
            format: showExportModal.toUpperCase(),
          }),
          type: 'success',
        });
      } catch (error) {
        setNotification({
          id: Date.now(),
          message: t('kb.export.failed', { error: exportErrorUserMessage(error) }),
          type: 'error',
        });
      } finally {
        setIsExporting(false);
        setShowExportModal(null);
      }
    }, 50);
  }, [
    showExportModal,
    selectedPmids,
    uniqueArticles,
    setNotification,
    settings.export,
    findRelatedInsights,
    t,
  ]);

  return {
    viewMode,
    setViewMode,
    sortOrder,
    setSortOrder,
    currentPage,
    setCurrentPage,
    articleInDetail,
    setArticleInDetail,
    showDeleteModal,
    setShowDeleteModal,
    showExportModal,
    setShowExportModal,
    isExporting,
    topics,
    tags,
    articleTypes,
    journals,
    filteredArticles,
    paginatedArticles,
    isVirtualizedList,
    isPageAllSelected,
    totalPages,
    handleSelect,
    handleSelectAll,
    handleDelete,
    handleConfirmExport,
    findRelatedInsights,
    uniqueArticles,
    onFilterChange,
    filter,
    selectedPmids,
    setSelectedPmids,
    onViewChange,
    onAnalyzeJournal,
  };
};
