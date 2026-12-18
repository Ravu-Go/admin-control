import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { downloadReport, exportReport, loadReport, loadReportExport, REPORT_KINDS, reportKeys, reportPeriod, type Report, type ReportAudience, type ReportExport, type ReportKind } from '../../api/reports';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, KpiCard, Panel } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Tabs, TabPanel } from '../../design/Tabs';
import { LoadingState } from '../../design/States';
import { ProtectedPaymentAction } from '../payments/PaymentsScreen';
import { AutomationHealthPanel } from './AutomationHealthPanel';
import { BREAKDOWN, METRICS, TABLE, TABS, TREND, labelOf, useReportCopy, type MetricCopy } from './report-copy';
import './Reports.css';
import { Select } from '../../design/Select';

const PERIODS = [7, 30, 90] as const;
type Metric = Report['metrics'][number];
type Cell = Report['rows']['items'][number]['cells'][number];

/** A21 Reports & automation health: one filter set (period, area, audience) applies to every view and to its export. */
export function ReportsScreen() {
  const { text, pick, locale } = useReportCopy();
  const { session, clear } = useStaffSession();
  const [params, setParams] = useSearchParams();
  const view: ReportKind = REPORT_KINDS.includes(params.get('view') as ReportKind) ? params.get('view') as ReportKind : 'verification';
  const days = PERIODS.includes(Number(params.get('period')) as 7) ? Number(params.get('period')) : 7;
  const audience: ReportAudience = params.get('audience') === 'clients' ? 'clients' : params.get('audience') === 'drivers' ? 'drivers' : 'all';
  const area = /^[1-9]\d{0,17}$/.test(params.get('area_id') ?? '') ? params.get('area_id')! : '';
  const range = reportPeriod(days);
  const filters = { ...range, audience, ...(area ? { area_id: area } : {}) };
  const result = useQuery({ queryKey: reportKeys.report(view, filters), queryFn: ({ signal }) => loadReport(view, filters, signal), retry: false, refetchInterval: 60_000 });
  const denied = result.error instanceof StaffAuthError && result.error.status === 403;
  const expired = result.error instanceof StaffAuthError && result.error.status === 401;
  useEffect(() => { if (expired) clear(); }, [expired, clear]);
  const [exporting, setExporting] = useState(false); const [receipt, setReceipt] = useState<ReportExport | null>(null);
  const [downloading, setDownloading] = useState(false); const [downloadFailed, setDownloadFailed] = useState(false); const downloadLock = useRef(false);
  const canExport = !!session?.permissions.includes('exports.create');
  const exportQuery = useQuery({
    queryKey: ['reports', 'export', receipt?.id],
    queryFn: ({ signal }) => loadReportExport(receipt!.id, signal),
    enabled: canExport && receipt?.status === 'queued',
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: query => query.state.status !== 'error' && (query.state.data?.status ?? 'queued') === 'queued' ? 2_000 : false,
  });
  const exportReceipt = exportQuery.data ?? receipt;
  const change = (key: string, value: string) => { setExporting(false); setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); return next; }); };
  const date = (value: string) => new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short' }).format(new Date(value));
  const report = result.data?.report;
  const lastDay = new Date(Date.parse(range.to) - 1).toISOString();
  return <div className="reports-screen">
    <PageHeader title={text('Reports & automation health', 'Ripoti na afya ya uthibitishaji wa kiotomatiki')}
      subtitle={`${date(range.from)}–${date(lastDay)} · EAT · ${text('Filters apply to every view · Denominators remain visible', 'Vichujio vinatumika kwa kila mwonekano · Vigawanyo vinaonekana')}`}
      action={<Button kind="secondary" disabled={!canExport || !report || result.isFetching || (exportReceipt?.status === 'queued' && !exportQuery.isError)} title={canExport ? undefined : text('Exports need permission to create exports.', 'Kuhamisha kunahitaji ruhusa ya kuhamisha.')} onClick={() => { setReceipt(null); setDownloadFailed(false); setExporting(true); }}>{text('Export filtered report…', 'Hamisha ripoti iliyochujwa…')}</Button>}
      tabs={<Tabs idPrefix="reports" label={text('Report views', 'Mionekano ya ripoti')} value={view} onChange={key => change('view', key === 'verification' ? '' : key)} items={REPORT_KINDS.map(kind => ({ id: kind, label: pick(TABS[kind]) }))}/>}/>
    <TabPanel id={view} idPrefix="reports">
      <div className="report-filters">
        <div className="report-filter"><label htmlFor="report-period">{text('Period', 'Kipindi')}</label><Select density="compact" id="report-period" value={days} onChange={event => change('period', event.target.value === '7' ? '' : event.target.value)}>{PERIODS.map(value => <option key={value} value={value}>{text(`Last ${value} days`, `Siku ${value} zilizopita`)}</option>)}</Select></div>
        <div className="report-filter"><label htmlFor="report-area">{text('Area', 'Eneo')}</label><Select density="compact" id="report-area" value={area} onChange={event => change('area_id', event.target.value)}><option value="">{text('All permitted areas', 'Maeneo yote yanayoruhusiwa')}</option>{report?.areas.map(item => <option key={item.id} value={item.id}>{pick([item.name.en, item.name.sw])}</option>)}</Select></div>
        <div className="report-filter"><label htmlFor="report-audience">{text('Audience', 'Walengwa')}</label><Select density="compact" id="report-audience" value={audience} onChange={event => change('audience', event.target.value === 'all' ? '' : event.target.value)}><option value="all">{text('Clients and drivers', 'Wateja na madereva')}</option><option value="clients">{text('Clients', 'Wateja')}</option><option value="drivers">{text('Drivers', 'Madereva')}</option></Select></div>
        <p className="report-freshness" role="status">{result.isFetching ? text('Refreshing…', 'Inasasisha…') : result.data ? `${text('Updated', 'Imesasishwa')} ${new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(result.data.updatedAt))} EAT · ${text('refreshes every minute', 'husasishwa kila dakika')}` : ''}</p>
      </div>
      {canExport && exportReceipt && exportQuery.isError && <Panel title={text('Export status unavailable', 'Hali ya ripoti haipatikani')} className="report-receipt">
        <Button kind="secondary" disabled={exportQuery.isFetching} onClick={() => void exportQuery.refetch()}>{text('Check status again', 'Angalia hali tena')}</Button>
      </Panel>}
      {canExport && !exportQuery.isError && exportReceipt?.status === 'queued' && <Panel title={text('Report export queued', 'Ripoti iko kwenye foleni')} className="report-receipt">
        <p role="status">{text('The CSV will be available here when ready.', 'Faili la CSV litaonekana hapa likiwa tayari.')}</p>
      </Panel>}
      {canExport && !exportQuery.isError && (exportReceipt?.status === 'failed' || exportReceipt?.status === 'expired') && <Panel title={exportReceipt.status === 'failed' ? text('Report export failed', 'Ripoti haikutengenezwa') : text('Report export expired', 'Muda wa ripoti umeisha')} className="report-receipt">
        <p role="status">{text('Create a fresh export to download the report.', 'Unda ripoti mpya ili kuipakua.')}</p>
      </Panel>}
      {canExport && !exportQuery.isError && exportReceipt?.status === 'ready' && <Panel title={text('Private report export ready', 'Ripoti binafsi iko tayari')} className="report-receipt"><p>{text(`${exportReceipt.row_count} rows · available to you for 15 minutes`, `Safu ${exportReceipt.row_count} · inapatikana kwako kwa dakika 15`)}</p>
        <Button disabled={downloading || !canExport} onClick={() => { if (downloadLock.current) return; downloadLock.current = true; setDownloading(true); setDownloadFailed(false);
          void downloadReport(exportReceipt.id).then(blob => { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `ravu-${exportReceipt.kind}-report-${exportReceipt.id}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); })
            .catch(() => setDownloadFailed(true)).finally(() => { downloadLock.current = false; setDownloading(false); }); }}>{text('Download CSV', 'Pakua CSV')}</Button>
        {downloadFailed && <p role="alert">{text('The export has expired or is no longer available. Create a fresh export.', 'Faili limeisha muda au halipatikani. Unda jipya.')}</p>}</Panel>}
      {result.isPending ? <LoadingState previousTimestamp={null}/> : denied || expired || !report ? <Panel title={text('Report unavailable', 'Ripoti haipatikani')}><p role="alert">{denied ? text('You do not have access to reports for this scope.', 'Huna ruhusa ya ripoti kwa wigo huu.') : text('The report could not be loaded. Nothing is estimated.', 'Ripoti haikupakiwa. Hakuna kinachokadiriwa.')}</p><Button onClick={() => void result.refetch()}>{text('Retry', 'Jaribu tena')}</Button></Panel>
        : <ReportBody report={report}/>}
    </TabPanel>
    <AutomationHealthPanel/>
    {exporting && report && <ProtectedPaymentAction title={text(`Export filtered ${pick(TABS[view]).toLowerCase()} report`, `Hamisha ripoti ya ${pick(TABS[view]).toLowerCase()} iliyochujwa`)} action="exports.create" contextKey={JSON.stringify([view, filters])} version={1} currentVersion={1}
      valid={canExport && !result.isFetching && !result.isError} onCancel={() => setExporting(false)} execute={async command => { setReceipt(await exportReport(view, filters, command, command.idempotencyKey)); setExporting(false); }}/>}
  </div>;
}

function ReportBody({ report }: { report: Report }) {
  const { text, pick, locale } = useReportCopy();
  const number = new Intl.NumberFormat(locale);
  const percent = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : '—');
  const money = (minor: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'TZS', maximumFractionDigits: 0, ...(minor >= 100_000_000 ? { notation: 'compact', maximumSignificantDigits: 3 } : {}) }).format(minor / 100);
  const kind = report.kind;
  const cards = Object.entries(METRICS[kind]).map(([key, copy]) => ({ copy, metric: report.metrics.find(item => item.key === key) })).filter((item): item is { copy: MetricCopy; metric: Metric } => !!item.metric);
  const value = (metric: Metric, copy: MetricCopy): string | null => {
    if (metric.availability === 'unavailable') return null;
    if (copy.format === 'policy') return '0%';
    if (copy.format === 'amount') return money(metric.amount?.amount_minor ?? 0);
    if (copy.format === 'count') return number.format(metric.numerator ?? 0);
    return percent(metric.numerator ?? 0, metric.denominator ?? 0);
  };
  const detail = (metric: Metric, copy: MetricCopy): string => {
    const n = metric.numerator === null ? '—' : number.format(metric.numerator); const d = metric.denominator === null ? '—' : number.format(metric.denominator);
    const base = copy.detail ? pick(copy.detail(n, d)) : `${n} / ${d} ${copy.unit ? pick(copy.unit) : ''}`.trim();
    return metric.availability === 'unavailable' ? `${text('Not connected', 'Haijaunganishwa')} · ${base}` : base;
  };
  const approvals = report.metrics.find(item => item.key === 'approvals');
  const unit = report.trend.unit;
  const chart = report.trend.points.map(point => {
    const shown = unit === 'percent' ? (point.denominator ? Math.round((point.numerator / point.denominator) * 100) : null) : unit === 'tzs' ? (point.amount_minor ?? 0) / 100 : point.numerator;
    return { label: new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${point.date}T00:00:00Z`)), value: shown ?? 0,
      text: shown === null ? '—' : unit === 'percent' ? `${shown}%` : unit === 'tzs' ? money(point.amount_minor ?? 0) : number.format(shown) };
  });
  const most = Math.max(1, ...report.breakdown.items.map(item => item.count));
  const columns = TABLE[kind].columns;
  const cellText = (cell: Cell | undefined): string => {
    if (!cell) return '—';
    if (cell.availability === 'unavailable') return cell.denominator === null ? '—' : `— / ${number.format(cell.denominator)}`;
    if (cell.amount_minor !== null && cell.numerator === null) return money(cell.amount_minor);
    if (cell.numerator !== null && cell.denominator !== null) return `${number.format(cell.numerator)} / ${number.format(cell.denominator)} (${percent(cell.numerator, cell.denominator)})`;
    return cell.numerator === null ? '—' : number.format(cell.numerator);
  };
  return <>
    <div className="report-metrics" style={{ '--report-cards': cards.length } as CSSProperties}>
      {cards.map(({ metric, copy }) => <KpiCard key={metric.key} icon={copy.icon} label={pick(copy.label)} context="" value={value(metric, copy)} detail={detail(metric, copy)}/>)}
    </div>
    <div className="report-charts">
      <Panel title={pick(TREND[kind].title)} showDescription description={kind === 'verification' && approvals ? `${pick(TREND[kind].description)} · ${number.format(approvals.numerator ?? 0)} / ${number.format(approvals.denominator ?? 0)} ${text('decisions approved', 'maamuzi yameidhinishwa')}` : pick(TREND[kind].description)}>
        <div className="report-trend" role="img" aria-label={`${pick(TREND[kind].title)}: ${chart.map(point => `${point.label} ${point.text}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ top: 24, right: 12, left: 12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)"/><XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8}/><YAxis hide domain={[0, unit === 'percent' ? 100 : 'auto']}/>
            <Tooltip formatter={(_value, _name, item) => [(item.payload as { text: string }).text, pick(TREND[kind].title).split(' · ')[0]]} cursor={{ fill: 'var(--color-light)' }}/>
            <Bar dataKey="value" fill="var(--color-blue)" radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false}>{chart.length <= 31 && <LabelList dataKey="text" position="top" className="report-bar-label"/>}</Bar>
          </BarChart></ResponsiveContainer>
        </div>
      </Panel>
      <Panel title={`${pick(BREAKDOWN[kind])} · ${number.format(report.breakdown.total)} ${text('total', 'jumla')}`}>
        {report.breakdown.items.length === 0 ? <p className="report-empty">{text('Nothing recorded in this period.', 'Hakuna kilichorekodiwa katika kipindi hiki.')}</p>
          : <ul className="report-bars">{report.breakdown.items.map((item, index) => <li key={item.key} style={{ '--bar': item.count / most, '--row': index } as CSSProperties}>
            <span>{labelOf(item.key, pick)}</span><span className="report-bar-track" aria-hidden="true"><span className="report-bar-fill"/></span><strong>{number.format(item.count)}</strong></li>)}</ul>}
      </Panel>
    </div>
    <Panel title={pick(TABLE[kind].title)} className="report-table-panel">
      {report.rows.items.length === 0 ? <p className="report-empty">{text('No rows for these filters.', 'Hakuna safu kwa vichujio hivi.')}</p>
        : <div className="report-table-scroll" tabIndex={0} role="region" aria-label={pick(TABLE[kind].title)}><table className="report-table"><thead><tr><th scope="col" className="row-number">#</th><th scope="col">{pick(TABLE[kind].first)}</th>{Object.values(columns).map(header => <th key={header[0]} scope="col">{pick(header)}</th>)}</tr></thead>
          <tbody>{report.rows.items.map((row, index) => <tr key={row.key}><td className="row-number">{index + 1}</td><th scope="row">{labelOf(row.key, pick)}</th>{Object.keys(columns).map(column => <td key={column}>{cellText(row.cells.find(cell => cell.key === column))}</td>)}</tr>)}</tbody></table></div>}
      {TABLE[kind].caption && <p className="report-caption">{pick(TABLE[kind].caption!)}</p>}
    </Panel>
  </>;
}
