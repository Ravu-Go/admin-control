import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { createAuditExport, downloadAuditExport, loadAudit, type AuditCategory, type AuditEntry, type AuditExportReceipt } from '../../api/audit';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { PageHeader } from '../../design/PageHeader';
import { useQueryChoice } from '../../design/Tabs';
import { ListToolbar, Pager } from '../administration/ListToolbar';
import { ProtectedPaymentAction } from '../payments/PaymentsScreen';
import './AuditLogScreen.css';

const filters = ['all', 'sign_in', 'members', 'staff', 'accounts', 'access', 'configuration', 'financial'] as const satisfies readonly AuditCategory[];
type AuditFilter = typeof filters[number];
const LIVE_INTERVAL = 10_000;
const auditSearch = (input: string) => input.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 60);

/** A23: the append-only log, newest first. Live mode re-reads the first page every 10 seconds; the filter lives in ?filter=. */
export function AuditLogScreen() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text = (en: string, translation: string) => sw ? translation : en;
  const { session, clear } = useStaffSession();
  const [filter, setFilter] = useQueryChoice<AuditFilter>('filter', filters, 'all');
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [live, setLive] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => { setQ(auditSearch(search)); setPage(1); }, 300); return () => window.clearTimeout(timer); }, [search]);
  const result = useQuery({ queryKey: ['audit', filter, page, q], queryFn: ({ signal }) => loadAudit({ page, category: filter, q }, signal),
    retry: false, placeholderData: keepPreviousData, refetchInterval: live && page === 1 ? LIVE_INTERVAL : false, refetchIntervalInBackground: false });
  const expired = result.error instanceof StaffAuthError && [401, 419].includes(result.error.status);
  useEffect(() => { if (expired) clear(); }, [expired, clear]);
  const exporting = params.get('export') === '1';
  const labels: Record<AuditFilter, string> = {
    all: text('All', 'Yote'), sign_in: text('Sign-ins', 'Kuingia'), members: text('Member activity', 'Shughuli za wanachama'), staff: text('Staff', 'Watumishi'),
    accounts: text('Accounts', 'Akaunti'), access: text('Access', 'Ufikiaji'), configuration: text('Configuration', 'Usanidi'), financial: text('Financial', 'Fedha'),
  };
  const [receipt, setReceipt] = useState<AuditExportReceipt | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const downloadLock = useRef(false);
  const canExport = !!session?.permissions.includes('exports.create') && session.permissions.includes('audit.read');
  const exportReady = canExport && result.isSuccess && !result.isPlaceholderData && q === auditSearch(search);
  const download = async (id: string) => {
    if (downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const blob = await downloadAuditExport(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ravu-audit-export-${id}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (error instanceof StaffAuthError && [401, 419].includes(error.status)) clear();
      else setDownloadFailed(true);
    } finally {
      downloadLock.current = false;
      setDownloading(false);
    }
  };
  const openExport = (open: boolean) => setParams(previous => { const copy = new URLSearchParams(previous); if (open) copy.set('export', '1'); else copy.delete('export'); return copy; }, { replace: true });
  const time = (value: string) => new Intl.DateTimeFormat(sw ? 'sw-TZ' : 'en-TZ', { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(value));
  const kindLabel = (kind: string) => ({ staff: text('Staff', 'Mtumishi'), rider: text('Rider', 'Abiria'), driver: text('Driver', 'Dereva'), partner: text('Partner', 'Mshirika'), unknown: text('User', 'Mtumiaji') })[kind] ?? kind;
  const columns: ColumnDef<AuditEntry>[] = [
    { id: 'when', header: text('When (EAT)', 'Lini (EAT)'), cell: ({ row }) => <time className="audit-time" dateTime={row.original.occurred_at}>{time(row.original.occurred_at)}</time> },
    { id: 'who', header: text('Who', 'Nani'), cell: ({ row }) => row.original.actor
      ? <div className="audit-actor"><strong>{row.original.actor.label}</strong><small>{kindLabel(row.original.actor.kind)}</small></div>
      : <span className="audit-muted">{text('System', 'Mfumo')}</span> },
    { id: 'what', header: text('What', 'Nini'), cell: ({ row }) => <div className="audit-action"><strong>{describe(row.original, text)}</strong><code>{row.original.action}</code></div> },
    { id: 'subject', header: text('Record', 'Rekodi'), cell: ({ row }) => <span>{row.original.subject.label ?? `${row.original.subject.type} ${row.original.subject.id}`}</span> },
    { id: 'details', header: text('Details', 'Maelezo'), cell: ({ row }) => <Details entry={row.original} text={text}/> },
  ];
  const denied = result.error instanceof StaffAuthError && result.error.status === 403;
  return <div className="audit-log">
    <PageHeader title={text('Audit log', 'Kumbukumbu za ukaguzi')}
      subtitle={text('Every sign-in, change and decision by staff, riders, drivers and partners', 'Kila kuingia, mabadiliko na uamuzi wa watumishi, abiria, madereva na washirika')}
      action={<Button icon="download" disabled={!exportReady} onClick={() => openExport(true)}>{text('Export authorised scope…', 'Hamisha wigo ulioidhinishwa…')}</Button>}/>
    <Panel title={text('Activity', 'Shughuli')} info={<>
      <p>{text('Append-only: entries cannot be edited or deleted. Each keeps the actor, time (EAT), record, old and new values, reason and request ID.', 'Haibadiliki: maingizo hayawezi kuhaririwa wala kufutwa. Kila moja huhifadhi mtendaji, muda (EAT), rekodi, thamani za zamani na mpya, sababu na kitambulisho cha ombi.')}</p>
      <p>{text('Member activity records which app action happened, never what was typed. Driver location pings are not listed.', 'Shughuli za wanachama hurekodi kitendo kilichofanyika kwenye programu, si kilichoandikwa. Mawimbi ya mahali pa dereva hayaorodheshwi.')}</p>
      <p>{text('Live refreshes the first page every 10 seconds. Export includes up to 1,000 newest events matching the filters.', 'Moja kwa moja husasisha ukurasa wa kwanza kila sekunde 10. Faili linajumuisha hadi matukio 1,000 mapya zaidi yanayolingana na vichujio.')}</p>
    </>}>
      <ListToolbar search={{ label: text('Search actions', 'Tafuta vitendo'), placeholder: text('Search actions', 'Tafuta vitendo'), value: search, onChange: setSearch, clearLabel: text('Clear search', 'Futa utafutaji') }}
        filter={{ label: text('Filter events', 'Chuja matukio'), value: filter, onChange: id => { setFilter(id as AuditFilter); setPage(1); }, options: filters.map(id => ({ id, label: labels[id] })) }}
        count={result.data ? `${result.data.total} ${text('entries', 'maingizo')}` : undefined}
        action={<Button kind="secondary" aria-pressed={live} className={live ? 'audit-live is-on' : 'audit-live'} onClick={() => setLive(value => !value)}>
          <span className="audit-live-dot" aria-hidden="true"/>{live ? text('Live', 'Moja kwa moja') : text('Paused', 'Imesimamishwa')}</Button>}/>
      {live && page === 1 && result.dataUpdatedAt > 0 && <p className="audit-updated" role="status">{text('Updated', 'Imesasishwa')} {time(new Date(result.dataUpdatedAt).toISOString())}</p>}
      {result.error && !expired ? <div role="alert" className="audit-error"><p>{denied ? text('You do not have access to the audit log.', 'Huna ruhusa ya kuona kumbukumbu za ukaguzi.') : text('The audit log could not be loaded. Try again.', 'Kumbukumbu za ukaguzi hazikupakiwa. Jaribu tena.')}</p>
        {!denied && <Button kind="secondary" onClick={() => void result.refetch()}>{text('Try again', 'Jaribu tena')}</Button>}</div> : <>
        <DataTable rows={result.data?.data ?? []} columns={columns} externalPagination pagination={result.data?.perPage ? { page, per_page: result.data.perPage } : null} filterable={false} loading={result.isPending} previousTimestamp={null}/>
        {result.data && <Pager page={page} last={result.data.lastPage} onPage={setPage} labels={{ previous: text('Newer', 'Mapya zaidi'), next: text('Older', 'Ya zamani'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>}
      </>}
    </Panel>
    {canExport && receipt && <Panel title={text('Private audit export ready', 'Faili binafsi la ukaguzi liko tayari')}>
      <p>{text(`${receipt.row_count} events · available to you for 15 minutes`, `Matukio ${receipt.row_count} · inapatikana kwako kwa dakika 15`)}</p>
      <Button disabled={downloading} onClick={() => void download(receipt.id)}>{text('Download CSV', 'Pakua CSV')}</Button>
      {downloadFailed && <p role="alert">{text('The export expired or is unavailable. Create a fresh export.', 'Muda wa faili umeisha au halipatikani. Unda jipya.')}</p>}
    </Panel>}
    {exporting && canExport && <ProtectedPaymentAction
      title={text(`Export audit events · ${labels[filter]}${q ? ` · ${q}` : ''}`, `Hamisha matukio ya ukaguzi · ${labels[filter]}${q ? ` · ${q}` : ''}`)}
      action="exports.create" contextKey={JSON.stringify([filter, q])} version={1} currentVersion={1}
      valid={exportReady} onCancel={() => openExport(false)} execute={async command => {
        setReceipt(await createAuditExport({ category: filter, ...(q ? { q } : {}) }, command.reason, command.idempotencyKey));
        setDownloadFailed(false);
        openExport(false);
      }}/> }
  </div>;
}

type Text = (en: string, sw: string) => string;

/** Plain-language summary for common actions; anything else shows its code. */
function describe(entry: AuditEntry, text: Text): string {
  const changes = (entry.changes && typeof entry.changes === 'object' && !Array.isArray(entry.changes) ? entry.changes : {}) as Record<string, unknown>;
  const route = typeof changes.route === 'string' ? changes.route.replace(/^api\/v1\/(admin\/console\/)?/, '') : '';
  const known: Record<string, string> = {
    'member.signed_in': text('Signed in to the app', 'Aliingia kwenye programu'), 'member.signed_out': text('Signed out of the app', 'Alitoka kwenye programu'),
    'staff.login_password_verified': text('Console password accepted', 'Nenosiri la dashibodi limekubaliwa'), 'staff.mfa_verified': text('Signed in to the console', 'Aliingia kwenye dashibodi'),
    'staff.logged_out': text('Signed out of the console', 'Alitoka kwenye dashibodi'), 'staff.invitation_revoked': text('Deleted an invitation', 'Alifuta mwaliko'),
    'account.archived': text('Deleted an account', 'Alifuta akaunti'), 'account.reinstated': text('Reinstated an account', 'Alirejesha akaunti'),
    'account.erased': text('Permanently deleted an account', 'Alifuta akaunti kabisa'), 'account.closed': text('Closed an account', 'Alifunga akaunti'),
    'account.suspended': text('Disabled an account', 'Alisitisha akaunti'), 'account.active': text('Enabled an account', 'Aliwezesha akaunti'),
    'account.created': text('Created an account', 'Aliunda akaunti'),
  };
  if (entry.action === 'member.activity') return `${text('App action', 'Kitendo cha programu')} · ${String(changes.method ?? '')} ${route}`.trim();
  if (entry.action === 'staff.mutation_completed') return `${text('Console change', 'Mabadiliko ya dashibodi')} · ${String(changes.method ?? '')} ${route}`.trim();
  return known[entry.action] ?? entry.action.replace(/[._]/g, ' ');
}

function Details({ entry, text }: { entry: AuditEntry; text: Text }) {
  const has = (value: unknown) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0) && !(typeof value === 'object' && Object.keys(value as object).length === 0);
  const blocks = [[text('Changes', 'Mabadiliko'), entry.changes], [text('Before', 'Kabla'), entry.old_values], [text('After', 'Baada'), entry.new_values]] as const;
  return <div className="audit-details">
    {entry.reason && <p className="audit-reason">{entry.reason}</p>}
    {(blocks.some(([, value]) => has(value)) || entry.request_id) && <details>
      <summary>{text('Show values', 'Onyesha thamani')}</summary>
      {blocks.filter(([, value]) => has(value)).map(([label, value]) => <div key={label}><span>{label}</span><pre>{JSON.stringify(value, null, 2)}</pre></div>)}
      {entry.request_id && <div><span>{text('Request ID', 'Kitambulisho cha ombi')}</span><code>{entry.request_id}</code></div>}
    </details>}
  </div>;
}
