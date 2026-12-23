/**
 * Data Dashboard — Interactive Recharts + Scientometric Network Graphs
 */
import React, { useMemo, useRef } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Brush,
  PieChart,
  Pie,
  Cell,
  Treemap,
} from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import { motion } from 'framer-motion';
import type { KnowledgeBaseFilter } from '../types';
import type { View } from '../contexts/UIContext';
import { EmptyState } from './EmptyState';
import { DocumentPlusIcon } from './icons/DocumentPlusIcon';
import { DatabaseIcon } from './icons/DatabaseIcon';
import { useKnowledgeBase } from '../contexts/KnowledgeBaseContext';
import { useTranslation } from '../hooks/useTranslation';
import {
  countDashboardOpenAccessBuckets,
  countDashboardRetrievalSources,
  DASHBOARD_OA_BUCKET_COLORS,
  DASHBOARD_SOURCE_BUCKET_COLORS,
} from '../lib/dashboardArticleMetrics';
import { dashboardAccentFill } from './dashboardChartTheme';
import {
  ChartCard,
  CyberTooltip,
  TreemapCell,
  CoAuthorshipNetwork,
  CHART_PALETTE,
} from './dashboard/DashboardSubComponents';
import { ChartAccessibleTable } from './charts/ChartAccessibleTable';
import { PageHeader } from './ui/PageHeader';

interface DashboardViewProps {
  onFilterChange: (f: Partial<KnowledgeBaseFilter>) => void;
  onViewChange: (v: View) => void;
}

/** Slice share in the theme's text color; Recharts would paint it in the slice color. */
const PieShareLabel: React.FC<
  Pick<PieLabelRenderProps, 'x' | 'y' | 'textAnchor' | 'percent'> & {
    digits: number;
    minShare?: number;
  }
> = ({ x, y, textAnchor, percent = 0, digits, minShare = 0 }) =>
  percent > minShare ? (
    <text
      x={x}
      y={y}
      textAnchor={textAnchor}
      dominantBaseline="central"
      fontSize={12}
      fill="var(--color-text-primary)"
    >
      {`${(percent * 100).toFixed(digits)}%`}
    </text>
  ) : null;

const mutedLegendFormatter = (value: string | number) => (
  <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{String(value)}</span>
);

const DashboardViewComponent: React.FC<DashboardViewProps> = ({ onFilterChange, onViewChange }) => {
  const { t, lang } = useTranslation();
  const { getArticles } = useKnowledgeBase();
  const articles = useMemo(() => getArticles('all'), [getArticles]);

  const refYears = useRef<HTMLDivElement>(null);
  const refJournals = useRef<HTMLDivElement>(null);
  const refTypes = useRef<HTMLDivElement>(null);
  const refOA = useRef<HTMLDivElement>(null);
  const refSource = useRef<HTMLDivElement>(null);
  const refKeywords = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    if (!articles.length) return null;

    const yearMap = new Map<string, number>();
    for (const a of articles)
      if (a.pubYear) yearMap.set(a.pubYear, (yearMap.get(a.pubYear) ?? 0) + 1);
    const years = [...yearMap.entries()]
      .sort(([a], [b]) => parseInt(a) - parseInt(b))
      .map(([year, count]) => ({ year, count }));

    const journalMap = new Map<string, number>();
    for (const a of articles)
      if (a.journal) journalMap.set(a.journal, (journalMap.get(a.journal) ?? 0) + 1);
    const journals = [...journalMap.entries()]
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({
        name: name.length > 30 ? name.slice(0, 28) + '…' : name,
        fullName: name,
        count,
      }));

    const typeMap = new Map<string, number>();
    for (const a of articles) {
      const articleType = a.articleType || '';
      typeMap.set(articleType, (typeMap.get(articleType) ?? 0) + 1);
    }
    const types = [...typeMap.entries()]
      .sort(([, a], [, b]) => b - a)
      .map(([articleType, value]) => ({
        articleType,
        name: articleType || t('dashboard.type.other'),
        value,
      }));

    const oaCounts = countDashboardOpenAccessBuckets(articles);
    const oa = [
      { bucket: 'open' as const, name: t('dashboard.oa.open'), value: oaCounts.open },
      { bucket: 'unknown' as const, name: t('dashboard.oa.unknown'), value: oaCounts.unknown },
      { bucket: 'closed' as const, name: t('dashboard.oa.closed'), value: oaCounts.closed },
    ].filter((row) => row.value > 0);

    const sourceCounts = countDashboardRetrievalSources(articles);
    const source = [
      { bucket: 'pubmed' as const, name: t('dashboard.source.pubmed'), value: sourceCounts.pubmed },
      {
        bucket: 'preprint' as const,
        name: t('dashboard.source.preprint'),
        value: sourceCounts.preprint,
      },
      { bucket: 'other' as const, name: t('dashboard.source.other'), value: sourceCounts.other },
    ].filter((s) => s.value > 0);

    const kwMap = new Map<string, number>();
    for (const a of articles)
      for (const kw of a.keywords ?? []) {
        const k = kw.trim().toLowerCase();
        if (k.length > 2 && k.length < 40) kwMap.set(k, (kwMap.get(k) ?? 0) + 1);
      }
    const keywords = [...kwMap.entries()]
      .sort(([, a], [, b]) => b - a)
      .slice(0, 40)
      .map(([name, value]) => ({ name, value }));

    return { years, journals, types, oa, source, keywords };
  }, [articles, t]);

  if (!data) {
    return (
      <div
        data-testid="empty-view"
        className="grid min-h-[calc(100vh-200px)] grid-cols-1 grid-rows-[auto_1fr]"
      >
        <PageHeader title={t('dashboard.title')} />
        <EmptyState
          icon={<DatabaseIcon className="h-24 w-24" />}
          title={t('dashboard.empty.title')}
          message={t('dashboard.empty.message')}
          action={{
            text: t('dashboard.empty.action'),
            onClick: () => onViewChange('orchestrator'),
            icon: <DocumentPlusIcon className="h-5 w-5" />,
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8 animate-fadeIn">
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.subtitle', {
          count: articles.length.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US'),
        })}
      />

      {/* Row 1: Years + Journals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title={t('dashboard.chart.years')}
          subtitle={t('dashboard.chart.years_sub')}
          exportName="publications-per-year.svg"
          chartRef={refYears}
        >
          <ResponsiveContainer width="100%" height={270}>
            <BarChart data={data.years} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,133,144,0.1)" />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
              />
              <Tooltip content={(props) => <CyberTooltip {...props} />} />
              <Bar dataKey="count" name={t('dashboard.series.articles')} radius={[4, 4, 0, 0]}>
                {data.years.map((row) => (
                  <Cell key={row.year} fill={CHART_PALETTE[0]} fillOpacity={0.82} />
                ))}
              </Bar>
              {data.years.length > 8 && (
                <Brush
                  dataKey="year"
                  height={18}
                  stroke={CHART_PALETTE[0]}
                  fill="color-mix(in srgb, var(--color-brand-accent) 12%, transparent)"
                  travellerWidth={6}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={t('dashboard.chart.journals')}
          subtitle={t('dashboard.chart.journals_sub')}
          exportName="top-journals.svg"
          chartRef={refJournals}
        >
          <ResponsiveContainer width="100%" height={270}>
            <BarChart
              data={data.journals}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(125,133,144,0.1)"
                horizontal={false}
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={150}
                tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
              />
              <Tooltip content={(props) => <CyberTooltip {...props} />} />
              <Bar
                dataKey="count"
                name={t('dashboard.series.articles')}
                radius={[0, 4, 4, 0]}
                onClick={(d) => {
                  const payload = d.payload as { fullName?: string; name?: string };
                  onFilterChange({ selectedJournals: [payload.fullName ?? payload.name ?? ''] });
                  onViewChange('knowledgeBase');
                }}
              >
                {data.journals.map((row) => (
                  <Cell key={row.fullName} fill={CHART_PALETTE[1]} fillOpacity={0.82} />
                ))}
              </Bar>
              {data.journals.length > 6 && (
                <Brush
                  dataKey="name"
                  height={14}
                  stroke={CHART_PALETTE[1]}
                  fill={dashboardAccentFill(0.08)}
                  travellerWidth={6}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Row 2: Article Types + OA + Source */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <ChartCard
          title={t('dashboard.chart.types')}
          subtitle={t('dashboard.chart.types_sub')}
          exportName="article-types.svg"
          chartRef={refTypes}
        >
          <ResponsiveContainer width="100%" height={270}>
            <PieChart>
              <Pie
                data={data.types}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={46}
                outerRadius={78}
                paddingAngle={3}
                label={(props) => <PieShareLabel {...props} digits={0} minShare={0.06} />}
                labelLine={{ stroke: 'rgba(125,133,144,0.4)' }}
                onClick={(d) => {
                  const payload = d.payload as { articleType?: string } | undefined;
                  const articleType = payload?.articleType ?? '';
                  if (!articleType) return;
                  onFilterChange({ selectedArticleTypes: [articleType] });
                  onViewChange('knowledgeBase');
                }}
              >
                {data.types.map((row, typeIndex) => (
                  <Cell
                    key={row.articleType || row.name}
                    fill={CHART_PALETTE[typeIndex % CHART_PALETTE.length]}
                    fillOpacity={0.82}
                    stroke="transparent"
                  />
                ))}
              </Pie>
              <Tooltip content={(props) => <CyberTooltip {...props} />} />
              <Legend iconType="circle" iconSize={8} formatter={mutedLegendFormatter} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={t('dashboard.chart.oa')}
          subtitle={t('dashboard.chart.oa_sub')}
          exportName="open-access.svg"
          chartRef={refOA}
        >
          <ResponsiveContainer width="100%" height={270}>
            <PieChart>
              <Pie
                data={data.oa}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={46}
                outerRadius={78}
                paddingAngle={4}
                label={(props) => <PieShareLabel {...props} digits={1} />}
                labelLine={{ stroke: 'rgba(125,133,144,0.4)' }}
              >
                {data.oa.map((row) => (
                  <Cell
                    key={row.bucket}
                    fill={DASHBOARD_OA_BUCKET_COLORS[row.bucket]}
                    fillOpacity={row.bucket === 'unknown' ? 0.75 : 0.85}
                    stroke="transparent"
                  />
                ))}
              </Pie>
              <Tooltip content={(props) => <CyberTooltip {...props} />} />
              <Legend iconType="circle" iconSize={8} formatter={mutedLegendFormatter} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={t('dashboard.chart.source')}
          subtitle={t('dashboard.chart.source_sub')}
          exportName="source-distribution.svg"
          chartRef={refSource}
        >
          <ResponsiveContainer width="100%" height={270}>
            <PieChart>
              <Pie
                data={data.source}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={46}
                outerRadius={78}
                paddingAngle={4}
                label={(props) => <PieShareLabel {...props} digits={1} />}
                labelLine={{ stroke: 'rgba(125,133,144,0.4)' }}
              >
                {data.source.map((row) => (
                  <Cell
                    key={row.bucket}
                    fill={DASHBOARD_SOURCE_BUCKET_COLORS[row.bucket]}
                    fillOpacity={0.85}
                    stroke="transparent"
                  />
                ))}
              </Pie>
              <Tooltip content={(props) => <CyberTooltip {...props} />} />
              <Legend iconType="circle" iconSize={8} formatter={mutedLegendFormatter} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Row 3: Keyword Clusters */}
      {data.keywords.length > 0 && (
        <ChartCard
          title={t('dashboard.chart.keywords')}
          subtitle={t('dashboard.chart.keywords_sub', { count: data.keywords.length })}
          exportName="keyword-clusters.svg"
          chartRef={refKeywords}
        >
          <ResponsiveContainer width="100%" height={340}>
            <Treemap
              data={data.keywords}
              dataKey="value"
              nameKey="name"
              aspectRatio={4 / 3}
              content={(props) => <TreemapCell {...props} />}
            />
          </ResponsiveContainer>
        </ChartCard>
      )}

      {/* Row 4: Co-authorship Network */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="glass-panel rounded-xl p-4"
      >
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-text-primary">
            {t('dashboard.chart.coauthors')}
          </h3>
          <p className="text-xs text-text-secondary mt-0.5">{t('dashboard.chart.coauthors_sub')}</p>
        </div>
        <CoAuthorshipNetwork articles={articles} />
      </motion.div>

      {/* Screen-reader data tables — twin every chart that relies on color alone
          (pie/treemap) as well as the two bar charts, so no chart is color-only. */}
      <div className="sr-only" aria-label={t('dashboard.a11y.tables')}>
        <ChartAccessibleTable
          caption={t('dashboard.a11y.years_caption')}
          columns={[
            { key: 'year', label: t('dashboard.a11y.year'), render: (r) => r.year },
            { key: 'count', label: t('dashboard.a11y.articles'), render: (r) => r.count },
          ]}
          rows={data.years}
          rowKey={(r) => r.year}
        />
        <ChartAccessibleTable
          caption={t('dashboard.a11y.journals_caption')}
          columns={[
            { key: 'name', label: t('dashboard.a11y.journal'), render: (r) => r.name },
            { key: 'count', label: t('dashboard.a11y.articles'), render: (r) => r.count },
          ]}
          rows={data.journals}
          rowKey={(r) => r.fullName}
        />
        <ChartAccessibleTable
          caption={t('dashboard.a11y.types_caption')}
          columns={[
            { key: 'name', label: t('dashboard.a11y.type'), render: (r) => r.name },
            { key: 'value', label: t('dashboard.a11y.articles'), render: (r) => r.value },
          ]}
          rows={data.types}
          // Disambiguated, not derived from the translated display label: an
          // empty articleType bucket renders as "Other" (dashboard.type.other)
          // and can coexist with a genuine articleType === "Other" bucket,
          // which would otherwise collide on the same React key.
          rowKey={(r) => (r.articleType ? `type:${r.articleType}` : 'type:__missing__')}
        />
        <ChartAccessibleTable
          caption={t('dashboard.a11y.oa_caption')}
          columns={[
            { key: 'name', label: t('dashboard.a11y.access_status'), render: (r) => r.name },
            { key: 'value', label: t('dashboard.a11y.articles'), render: (r) => r.value },
          ]}
          rows={data.oa}
          rowKey={(r) => r.bucket}
        />
        <ChartAccessibleTable
          caption={t('dashboard.a11y.source_caption')}
          columns={[
            { key: 'name', label: t('dashboard.a11y.source'), render: (r) => r.name },
            { key: 'value', label: t('dashboard.a11y.articles'), render: (r) => r.value },
          ]}
          rows={data.source}
          rowKey={(r) => r.bucket}
        />
        {data.keywords.length > 0 && (
          <ChartAccessibleTable
            caption={t('dashboard.a11y.keywords_caption')}
            columns={[
              { key: 'name', label: t('dashboard.a11y.keyword'), render: (r) => r.name },
              { key: 'value', label: t('dashboard.a11y.articles'), render: (r) => r.value },
            ]}
            rows={data.keywords}
            rowKey={(r) => r.name}
          />
        )}
      </div>
    </div>
  );
};

export default DashboardViewComponent;
