import { RollingNumber } from '../../design/RollingNumber';

/** Overview stat card with a period-over-period trend chip and a sparkline drawn from the daily series. */
export type TrendDirection = 'up' | 'down' | 'flat' | 'new';
export type Trend = { direction: TrendDirection; delta: number; ratio: number | null };

/** Change against the previous equally long period; null when the metric has no comparison (live snapshots). */
export function trendOf(current: number | null | undefined, previous: number | null | undefined): Trend | null {
  if (current == null || previous == null) return null;
  const delta = current - previous;
  if (previous === 0) return { direction: current > 0 ? 'new' : 'flat', delta, ratio: null };
  return { direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat', delta, ratio: delta / previous };
}

/** Points for a 100×32 viewBox; a flat or single-point series draws a level line mid-height. */
export function sparkPoints(values: number[]): string {
  if (values.length === 0) return '';
  const series = values.length === 1 ? [values[0]!, values[0]!] : values;
  const min = Math.min(...series), max = Math.max(...series), span = max - min;
  return series.map((value, index) => `${((index / (series.length - 1)) * 100).toFixed(2)},${(span === 0 ? 16 : 29 - ((value - min) / span) * 26).toFixed(2)}`).join(' ');
}

function Arrow({ direction }: { direction: TrendDirection }) {
  const path = direction === 'up' || direction === 'new' ? 'M8 13V3M3.5 7.5 8 3l4.5 4.5' : direction === 'down' ? 'M8 3v10M3.5 8.5 8 13l4.5-4.5' : 'M3 8h10M9 4l4 4-4 4';
  return <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

export function TrendCard({ label, context, value, detail, trend, trendText, trendNote, trendLabel, spark, meter, tone = 'light' }: {
  label: string; context: string; value: string | null; detail: string;
  /** Chip text ("+9.4%"), the note beside it ("+1,200 vs previous 7 days") and the full sentence for assistive technology. */
  trend: Trend | null; trendText: string; trendNote: string; trendLabel: string;
  spark?: number[] | undefined; tone?: 'light' | 'dark';
  /** A share shown as a bar at the card foot when there is no series, e.g. drivers online of registered drivers. */
  meter?: { ratio: number; label: string } | undefined;
}) {
  const points = spark && spark.length ? sparkPoints(spark) : '';
  const gradient = `spark-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return <section className={`kpi-card trend-card ${tone}`} aria-label={label}>
    <header><span>{label}</span><small>{context}</small></header>
    <strong>{value === null ? '—' : <RollingNumber value={value}/>}</strong>
    {trend && <p className="trend-row"><span className={`trend-chip ${trend.direction}`} aria-hidden="true"><Arrow direction={trend.direction}/>{trendText}</span><span className="trend-note" aria-hidden="true">{trendNote}</span><span className="sr-only">{trendLabel}</span></p>}
    <p className="trend-detail">{detail}</p>
    {meter && <div className="trend-meter"><div className="trend-meter-track" aria-hidden="true"><div className="trend-meter-fill" style={{ width: `${Math.min(100, Math.max(0, meter.ratio * 100))}%` }}/></div><small>{meter.label}</small></div>}
    {points && <svg className="trend-spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".28"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
      <polygon points={`0,32 ${points} 100,32`} fill={`url(#${gradient})`}/>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
    </svg>}
  </section>;
}
