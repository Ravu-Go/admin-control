import { useQuery } from '@tanstack/react-query';
import { automationHealthKey, loadAutomationHealth, type AutomationHealth } from '../../api/automation-health';
import { StaffAuthError } from '../../api/staff-auth';
import { Button, Panel, StatusBadge } from '../../design/components';
import { useReportCopy } from './report-copy';

type Metric = AutomationHealth['metrics'][number];
type Row = { key: string; label: string; status: 'success' | 'pending' | 'danger' | 'neutral'; badge: string; detail: string };

/** A21 automation health. System-wide, so the API serves it only to staff with report access for every area. */
export function AutomationHealthPanel() {
  const { text, locale } = useReportCopy();
  const result = useQuery({ queryKey: automationHealthKey, queryFn: ({ signal }) => loadAutomationHealth(signal), retry: false, refetchInterval: 60_000 });
  const number = new Intl.NumberFormat(locale);
  const time = (value: string) => new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
  const title = text('Automation health', 'Afya ya mifumo ya kiotomatiki');
  if (result.isPending) return <Panel title={title} className="report-automation"><p role="status">{text('Loading automation health…', 'Inapakia afya ya mifumo…')}</p></Panel>;
  if (result.isError) {
    const denied = result.error instanceof StaffAuthError && result.error.status === 403;
    return <Panel title={title} className="report-automation"><p className="report-empty">{denied ? text('Automation health needs report access for all areas.', 'Afya ya mifumo inahitaji ruhusa ya ripoti kwa maeneo yote.') : text('Automation health could not be loaded. Nothing is estimated.', 'Afya ya mifumo haikupakiwa. Hakuna kinachokadiriwa.')}</p>
      {!denied && <Button kind="secondary" onClick={() => void result.refetch()}>{text('Retry', 'Jaribu tena')}</Button>}</Panel>;
  }
  const { health, updatedAt } = result.data;
  const find = (key: string): Metric | undefined => health.metrics.find(item => item.key === key);
  const unreadable = text('Could not be read', 'Haikusomeka');
  const rows: Row[] = [];
  const scheduler = find('scheduler_running');
  if (scheduler) rows.push({ key: 'scheduler', label: text('Scheduler', 'Kipanga ratiba'),
    status: scheduler.availability === 'unavailable' ? 'neutral' : scheduler.numerator === 1 ? 'success' : 'danger',
    badge: scheduler.availability === 'unavailable' ? unreadable : scheduler.numerator === 1 ? text('Running', 'Inafanya kazi') : text('Not running', 'Haifanyi kazi'),
    detail: health.last_success_at ? `${text('Last heartbeat', 'Mapigo ya mwisho')} ${time(health.last_success_at)} EAT` : text('No heartbeat recorded', 'Hakuna mapigo yaliyorekodiwa') });
  const workers = find('workers_responding');
  if (workers) rows.push({ key: 'workers', label: text('Background workers', 'Wafanyakazi wa nyuma'),
    status: workers.availability === 'unavailable' || workers.numerator === null ? 'neutral' : workers.numerator === workers.denominator ? 'success' : workers.numerator === 0 ? 'danger' : 'pending',
    badge: workers.availability === 'unavailable' || workers.numerator === null ? unreadable : text(`${workers.numerator} of ${workers.denominator ?? 0} responding`, `${workers.numerator} kati ya ${workers.denominator ?? 0} wanajibu`),
    detail: text('Each queue runs a check every minute', 'Kila foleni hukagua kila dakika') });
  rows.push({ key: 'queue', label: text('Jobs waiting', 'Kazi zinazosubiri'), status: health.queue_depth === null ? 'neutral' : 'success',
    badge: health.queue_depth === null ? unreadable : number.format(health.queue_depth), detail: text('Across all background queues', 'Katika foleni zote za nyuma') });
  const failed = find('failed_jobs_24h');
  rows.push({ key: 'failed', label: text('Failed jobs', 'Kazi zilizoshindikana'),
    status: !failed || failed.numerator === null ? 'neutral' : failed.numerator === 0 ? 'success' : 'danger',
    badge: !failed || failed.numerator === null ? unreadable : text(`${number.format(failed.numerator)} in 24 hours`, `${number.format(failed.numerator)} ndani ya saa 24`),
    detail: health.failed_jobs === null ? unreadable : text(`${number.format(health.failed_jobs)} kept for review`, `${number.format(health.failed_jobs)} zimehifadhiwa kwa ukaguzi`) });
  const callbacks = find('payment_callbacks_waiting');
  if (callbacks) rows.push({ key: 'callbacks', label: text('Payment callbacks waiting', 'Taarifa za malipo zinazosubiri'),
    status: callbacks.numerator === null ? 'neutral' : callbacks.numerator === 0 ? 'success' : 'danger',
    badge: callbacks.numerator === null ? unreadable : number.format(callbacks.numerator), detail: text('Received over 5 minutes ago and not yet processed', 'Zilipokelewa zaidi ya dakika 5 zilizopita na bado hazijashughulikiwa') });
  const messages = find('messages_failed_24h');
  if (messages) rows.push({ key: 'messages', label: text('Messages failed', 'Ujumbe ulioshindikana'),
    status: messages.numerator === null ? 'neutral' : messages.numerator === 0 ? 'success' : 'pending',
    badge: messages.numerator === null ? unreadable : text(`${number.format(messages.numerator)} of ${number.format(messages.denominator ?? 0)}`, `${number.format(messages.numerator)} kati ya ${number.format(messages.denominator ?? 0)}`),
    detail: text('Messages created in the last 24 hours', 'Ujumbe ulioundwa ndani ya saa 24 zilizopita') });
  rows.push({ key: 'verification', label: text('Automatic verification', 'Uthibitishaji wa kiotomatiki'), status: health.verification_available ? 'success' : 'neutral',
    badge: health.verification_available ? text('Connected', 'Imeunganishwa') : text('Not connected', 'Haijaunganishwa'),
    detail: health.provider ?? text('All documents are reviewed by staff', 'Hati zote hukaguliwa na wafanyakazi') });
  return <Panel title={title} className="report-automation" showDescription description={`${text('System-wide · updated', 'Mfumo mzima · imesasishwa')} ${time(updatedAt)} EAT · ${text('refreshes every minute', 'husasishwa kila dakika')}`}>
    <ul className="report-automation-list">{rows.map(row => <li key={row.key}><span className="report-automation-label">{row.label}</span><StatusBadge status={row.status} label={row.badge}/><span className="report-automation-detail">{row.detail}</span></li>)}</ul>
  </Panel>;
}
