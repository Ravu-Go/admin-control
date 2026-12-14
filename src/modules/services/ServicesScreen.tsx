import { useStaffSession } from '../../app/StaffSession';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { categories, providerStates, requestStates, loadProviders, loadRequests, loadProvider, loadServiceRequest, type Provider, type ProviderDetail, type ServiceRequest } from '../../api/services';
import { Button, Panel, StatusBadge, Hint } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { PageHeader } from '../../design/PageHeader';
import { Tabs, TabPanel } from '../../design/Tabs';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { useCopy, useExpiry, type Text } from '../partners/partner-copy';
import { StaffAuthError } from '../../api/staff-auth';
import './Services.css';
import { Select } from '../../design/Select';

function serviceTime(value: string, sw: boolean): string { return new Intl.DateTimeFormat(sw ? 'sw-TZ' : 'en-GB', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) + ' EAT'; }
export function categoryLabel(key: string, text: Text): string { return ({ building_consultation: text('Building consultation', 'Ushauri wa ujenzi'), towing_recovery: text('Towing & recovery', 'Kuvuta na kuokoa magari'), salon: text('Salon & beauty', 'Saluni na urembo'), electrical: text('Electrical', 'Umeme'), plumbing: text('Plumbing', 'Mabomba'), babysitting: text('Childcare', 'Malezi ya watoto') })[key] ?? text('Other service', 'Huduma nyingine'); }
function stateLabel(key: string, text: Text): string { return ({ draft: text('Draft', 'Rasimu'), pending: text('Under review', 'Inakaguliwa'), approved: text('Approved', 'Imeidhinishwa'), published: text('Published', 'Imechapishwa'), paused: text('Paused', 'Imesitishwa'), suspended: text('Suspended', 'Imezimwa'), archived: text('Archived', 'Imehifadhiwa'), awaiting_quote: text('Awaiting quote', 'Inasubiri bei'), quoted: text('Quote received', 'Bei imepokelewa'), accepted: text('Accepted', 'Imekubaliwa'), declined: text('Declined', 'Imekataliwa'), cancelled: text('Cancelled', 'Imeghairiwa'), completed: text('Completed', 'Imekamilika'), disputed: text('Disputed', 'Ina mgogoro') })[key] ?? text('Unknown', 'Haijulikani'); }
function Badge({ value }: { value: string }) { const { text } = useCopy(); return <StatusBadge status={['published', 'accepted', 'completed', 'approved'].includes(value) ? 'success' : ['paused', 'suspended', 'disputed', 'cancelled', 'declined'].includes(value) ? 'danger' : ['pending', 'awaiting_quote', 'quoted'].includes(value) ? 'pending' : 'neutral'} label={stateLabel(value, text)}/>; }
function Failure({ error, retry }: { error: unknown; retry: () => void }) { const { text } = useCopy(); const denied = error instanceof StaffAuthError && error.status === 403; const missing = error instanceof StaffAuthError && error.status === 404; return <Panel title={denied ? text('Access unavailable', 'Ufikiaji haupatikani') : missing ? text('Record unavailable', 'Rekodi haipatikani') : text('Services unavailable', 'Huduma hazipatikani')}><p role="alert">{denied ? text('Your current permissions do not allow this view.', 'Ruhusa zako za sasa haziruhusu mwonekano huu.') : missing ? text('This record is unavailable in your permitted areas.', 'Rekodi hii haipatikani katika maeneo yako yaliyoruhusiwa.') : text('The current records could not be loaded. Reconnect and reload.', 'Rekodi za sasa hazikuweza kupakiwa. Unganisha tena na upakie.')}</p><Button kind="secondary" onClick={retry}>{text('Reload', 'Pakia tena')}</Button></Panel>; }
function Quote({ amount }: { amount: number | null }) { const { text, sw } = useCopy(); return <>{amount === null ? text('Not quoted', 'Bei haijatolewa') : new Intl.NumberFormat(sw ? 'sw-TZ' : 'en-TZ', { style: 'currency', currency: 'TZS', maximumFractionDigits: 2 }).format(amount / 100)}</>; }
function Pager({ page, last, change }: { page: number; last: number; change: (page: number) => void }) { const { text } = useCopy(); return <div className="service-pagination"><Button kind="secondary" disabled={page <= 1} onClick={() => change(page - 1)}>{text('Previous', 'Iliyopita')}</Button><span>{text(`Page ${page} of ${last}`, `Ukurasa ${page} kati ya ${last}`)}</span><Button kind="secondary" disabled={page >= last} onClick={() => change(page + 1)}>{text('Next', 'Inayofuata')}</Button></div>; }

export function ServicesScreen() {
 const { session } = useStaffSession();
 const { text, sw } = useCopy(); const [params, setParams] = useSearchParams(); const from = `/services${params.size ? '?' + params.toString() : ''}`;
 const candidate = params.get('view'); const view = candidate && ['requests', 'categories', 'disputes'].includes(candidate) ? candidate : 'providers';
 const number = Number(params.get('page') ?? 1); const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
 const q = (params.get('q') ?? '').slice(0, 120); const category = categories.find(key => key === params.get('category')) ?? ''; const area = (params.get('area_code') ?? '').slice(0, 50);
 const statuses = view === 'providers' || view === 'categories' ? providerStates : requestStates; const status = statuses.find(key => key === params.get('status')) ?? '';
 const providerFilters = { page, q, category, area_code: area, ...((view === 'providers' || view === 'categories') && status ? { status } : {}) };
 const directory = useQuery({ queryKey: ['services', 'providers', providerFilters], queryFn: ({ signal }) => loadProviders(providerFilters, signal), retry: false, gcTime: 0 });
 const requests = useQuery({ queryKey: ['services', 'requests', page, q, category, area, status, view], queryFn: ({ signal }) => loadRequests({ page, q, category, area_code: area, status: view === 'disputes' ? 'disputed' : status }, signal), enabled: view === 'requests' || view === 'disputes', retry: false, gcTime: 0 });
 useExpiry(directory.error); useExpiry(requests.error);
 function update(values: Record<string, string>) { const next = new URLSearchParams(params); for (const [key, value] of Object.entries(values)) { if (value) next.set(key, value); else next.delete(key); } if (!('page' in values)) next.delete('page'); setParams(next); }
 const providerColumns: ColumnDef<Provider>[] = [
  { accessorKey: 'name', header: text('Provider', 'Mtoa huduma'), cell: ({ row }) => <Link to={`/services/providers/${row.original.id}`} state={{ from }} className="service-provider-name">{row.original.name}</Link> },
  { id: 'category', header: text('Category', 'Aina'), cell: ({ row }) => categoryLabel(row.original.category, text) },
  { accessorKey: 'area_code', header: text('Area', 'Eneo') },
  { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <Badge value={row.original.status}/> },
  { accessorKey: 'open_requests', header: text('Open requests', 'Maombi wazi') },
 ];
 const requestColumns: ColumnDef<ServiceRequest>[] = [
  { id: 'id', header: text('Request', 'Ombi'), cell: ({ row }) => <Link to={`/services/requests/${row.original.id}`} state={{ from }}>SRV-{row.original.id}</Link> },
  { accessorKey: 'provider_name', header: text('Provider', 'Mtoa huduma') },
  { id: 'state', header: text('Status', 'Hali'), cell: ({ row }) => <Badge value={row.original.status}/> },
  { id: 'quote', header: text('Quoted price', 'Bei iliyotolewa'), cell: ({ row }) => <Quote amount={row.original.quoted_amount_minor}/> },
  { id: 'expiry', header: text('Quote expiry · EAT', 'Mwisho wa bei · EAT'), cell: ({ row }) => row.original.quote_expires_at ? <>{serviceTime(row.original.quote_expires_at, sw)}{row.original.quote_expired && <span className="service-expired">{text('Expired', 'Imeisha')}</span>}</> : '—' },
 ];
 const active = view === 'requests' || view === 'disputes' ? requests : directory;
 return <section className="services-screen">
  <PageHeader title={text('Services marketplace', 'Soko la huduma')} subtitle={text('Provider listings, quotes and service requests', 'Watoa huduma, bei na maombi ya huduma')}
   action={session?.permissions.includes('services.manage') ? <Link className="button primary" to="/services/new">{text('Add provider…', 'Ongeza mtoa huduma…')}</Link> : undefined}
   tabs={<Tabs idPrefix="services" label={text('Service views', 'Mionekano ya huduma')} value={view} onChange={key => update({ view: key, page: '1', status: '' })}
    items={(['providers', 'requests', 'categories', 'disputes'] as const).map(key => ({ id: key, label: ({ providers: text('Providers', 'Watoa huduma'), requests: text('Requests', 'Maombi'), categories: text('Categories', 'Aina'), disputes: text('Disputes', 'Migogoro') })[key] }))}/>}/>
  <TabPanel id={view} idPrefix="services">
  <form className="service-filters" aria-label={text('Filter services', 'Chuja huduma')} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); update({ q: String(form.get('q') ?? '').trim() }); }}>
   <label>{text('Search providers', 'Tafuta watoa huduma')}<input key={q} name="q" type="search" defaultValue={q} maxLength={120} placeholder={text('Provider name', 'Jina la mtoa huduma')}/></label>
   <label>{text('Category', 'Aina')}<Select density="compact" value={category} onChange={event => update({ category: event.target.value })}><option value="">{text('All categories', 'Aina zote')}</option>{categories.map(key => <option key={key} value={key}>{categoryLabel(key, text)}</option>)}</Select></label>
   <label>{text('Area', 'Eneo')}<Select density="compact" value={area} onChange={event => update({ area_code: event.target.value })}><option value="">{text('All permitted areas', 'Maeneo yote yaliyoruhusiwa')}</option>{directory.data?.meta.areas.map(key => <option key={key} value={key}>{key}</option>)}</Select></label>
   {view !== 'disputes' && <label>{text('Status', 'Hali')}<Select density="compact" value={status} onChange={event => update({ status: event.target.value })}><option value="">{text('All statuses', 'Hali zote')}</option>{statuses.map(key => <option key={key} value={key}>{stateLabel(key, text)}</option>)}</Select></label>}
   <Button type="submit">{text('Search', 'Tafuta')}</Button>{(q || category || area || status) && <Button kind="secondary" onClick={() => setParams({ view })}>{text('Clear filters', 'Ondoa vichujio')}</Button>}
  </form>
  {requests.error instanceof StaffAuthError && requests.error.status === 403 ? <Failure error={requests.error} retry={() => { void directory.refetch(); void requests.refetch(); }}/> : directory.isPending ? <LoadingState previousTimestamp={null}/> : directory.isError ? <Failure error={directory.error} retry={() => void directory.refetch()}/> : !directory.data ? null : <>
   <p className="service-context">{directory.data.meta.summary.providers} {text('matching providers in your permitted areas', 'watoa huduma wanaolingana katika maeneo yako')} · {text('Updated', 'Imesasishwa')} {serviceTime(directory.data.meta.server_time, sw)}</p>
   <div className={`service-bento ${view !== 'providers' ? 'service-bento-wide' : ''}`}>
    <Panel className="service-directory" title={view === 'providers' ? text('Service provider directory', 'Orodha ya watoa huduma') : view === 'categories' ? text('Service categories', 'Aina za huduma') : view === 'disputes' ? text('Disputed service requests', 'Maombi yenye migogoro') : text('Service requests', 'Maombi ya huduma')}>
     {view === 'categories' ? <div className="service-category-grid">{directory.data.meta.categories.length ? directory.data.meta.categories.map(item => <Link key={item.key} to={`?${new URLSearchParams({ view: 'providers', category: item.key, ...(area ? { area_code: area } : {}) })}`}><strong>{categoryLabel(item.key, text)}</strong><span>{item.total} {text('providers', 'watoa huduma')}</span></Link>) : <p>{text('No providers match these filters.', 'Hakuna watoa huduma wanaolingana na vichujio hivi.')}</p>}</div> : active.isPending ? <LoadingState previousTimestamp={null}/> : active.isError ? <Failure error={active.error} retry={() => void active.refetch()}/> : <>
      {view === 'providers' ? <DataTable rows={directory.data.data} columns={providerColumns} filterable={false} externalPagination pagination={directory.data.meta.pagination} previousTimestamp={null} loading={directory.isFetching}/> : <DataTable rows={requests.data?.data ?? []} columns={requestColumns} filterable={false} externalPagination pagination={requests.data?.meta.pagination} previousTimestamp={requests.data ? serviceTime(requests.data.meta.server_time, sw) : null} loading={requests.isFetching}/>}
      <Pager page={active.data?.meta.pagination.page ?? page} last={active.data?.meta.pagination.last_page ?? 1} change={value => update({ page: String(value) })}/>
     </>}
     <Hint>{text('Pricing is quote-based until accepted. Provider credentials and policies must be checked for the service; no safety guarantee is implied.', 'Bei hutegemea makadirio hadi yakubaliwe. Sifa na sera za mtoa huduma lazima zikaguliwe kwa huduma husika; hakuna dhamana ya usalama.')}</Hint>
    </Panel>
    {view === 'providers' && <>
     <Panel className="service-activity" title={text('Request activity', 'Shughuli za maombi')}>
      <dl className="service-stats"><div><dt>{text('Open requests', 'Maombi wazi')}</dt><dd>{directory.data.meta.summary.open_requests}</dd></div><div><dt>{text('Awaiting a quote', 'Yanasubiri bei')}</dt><dd>{directory.data.meta.summary.awaiting_quote}</dd></div></dl>
      <h3>{text('Latest awaiting quotes', 'Maombi mapya yanayosubiri bei')}</h3>
      {directory.data.meta.awaiting_requests.length ? <ul className="service-request-list">{directory.data.meta.awaiting_requests.map(row => <li key={row.id}><Link to={`/services/requests/${row.id}`} state={{ from }}><strong>SRV-{row.id}</strong><span>{row.provider_name}</span></Link><span>{categoryLabel(row.category, text)}</span></li>)}</ul> : <p>{text('No requests are waiting for a quote.', 'Hakuna maombi yanayosubiri bei.')}</p>}
      <Link className="service-panel-link" to={`?${new URLSearchParams({ ...Object.fromEntries(params), view: 'requests', page: '1', status: '' })}`}>{text('View service requests', 'Tazama maombi ya huduma')}</Link>
     </Panel>
     <Panel className="service-coverage" title={text('Category coverage', 'Watoa huduma kwa aina')}><ul className="service-category-list">{directory.data.meta.categories.map(item => <li key={item.key}><Link to={`?${new URLSearchParams({ view: 'providers', category: item.key, ...(area ? { area_code: area } : {}) })}`}>{categoryLabel(item.key, text)}<span>{item.total}</span></Link></li>)}</ul>{!directory.data.meta.categories.length && <p>{text('No providers match these filters.', 'Hakuna watoa huduma wanaolingana na vichujio hivi.')}</p>}</Panel>
    </>}
   </div>
  </>}
  </TabPanel>
 </section>;
}

export function ServiceRecord({ kind }: { kind: 'provider' | 'request' }) {
 const { text, sw } = useCopy(); const { recordId = '' } = useParams(); const location = useLocation(); const state = location.state as { from?: unknown } | null; const back = typeof state?.from === 'string' && /^\/services(?:\?|$)/.test(state.from) ? state.from : '/services';
 const result = useQuery<ProviderDetail | ServiceRequest>({ queryKey: ['services', kind, recordId], queryFn: ({ signal }) => kind === 'provider' ? loadProvider(recordId, signal) : loadServiceRequest(recordId, signal), retry: false, gcTime: 0 });useExpiry(result.error);
 if (result.isPending) return <LoadingState previousTimestamp={null}/>;
 if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
 const row = result.data;
 return <section className="services-screen"><PageHeader title={'name' in row ? row.name : `SRV-${row.id}`} subtitle={categoryLabel(row.category, text)} above={<Breadcrumbs items={[{ label: text('Services', 'Huduma'), to: back }, { label: 'name' in row ? row.name : `SRV-${row.id}` }]}/>}/>
  {'name' in row&&<Link className="service-panel-link" to={`/services/providers/${row.id}/governance`}>{text('Manage provider and proposals','Simamia mtoa huduma na mapendekezo')}</Link>}<div className="service-record-grid"><Panel title={text('Record details', 'Maelezo ya rekodi')}><dl className="service-details"><div><dt>{text('Status', 'Hali')}</dt><dd><Badge value={row.status}/></dd></div><div><dt>{text('Area', 'Eneo')}</dt><dd>{row.area_code}</dd></div>
   {'name' in row ? <><div><dt>{text('Provider contact', 'Mawasiliano ya mtoa huduma')}</dt><dd>{row.contact_masked}</dd></div><div><dt>{text('Open requests', 'Maombi wazi')}</dt><dd>{row.open_requests}</dd></div><div><dt>{text('Credentials recorded', 'Sifa zimerekodiwa')}</dt><dd>{row.credentials_on_file ? text('On file', 'Zipo') : text('Not on file', 'Hazipo')}</dd></div><div><dt>{text('Verification recorded', 'Uthibitisho umerekodiwa')}</dt><dd>{row.verified_on_file ? text('Yes', 'Ndiyo') : text('No', 'Hapana')}</dd></div></> : <><div><dt>{text('Provider', 'Mtoa huduma')}</dt><dd><Link to={`/services/providers/${row.provider_id}`} state={{ from: back }}>{row.provider_name}</Link></dd></div><div><dt>{text('Quoted price', 'Bei iliyotolewa')}</dt><dd><Quote amount={row.quoted_amount_minor}/></dd></div><div><dt>{text('Quote expires · EAT', 'Bei inaisha · EAT')}</dt><dd>{row.quote_expires_at ? serviceTime(row.quote_expires_at, sw) : '—'}{row.quote_expired && <span className="service-expired">{text('Expired', 'Imeisha')}</span>}</dd></div><div><dt>{text('Member acceptance recorded', 'Kukubali kwa mwanachama kumerekodiwa')}</dt><dd>{row.accepted_at ? serviceTime(row.accepted_at, sw) : text('Not recorded', 'Hakujarekodiwa')}</dd></div><div><dt>{text('Contact-sharing consent recorded', 'Ridhaa ya kushiriki mawasiliano imerekodiwa')}</dt><dd>{row.contact_consent ? text('Yes · contacts remain hidden', 'Ndiyo · mawasiliano yamefichwa') : text('No', 'Hapana')}</dd></div></>}
  </dl></Panel><Panel title={'name' in row ? text('Provider information', 'Taarifa za mtoa huduma') : text('Quote and privacy', 'Bei na faragha')}>
   {'description' in row ? <><p className="service-prose">{row.description}</p><h3>{text('Recorded policies', 'Sera zilizorekodiwa')}</h3><p className="service-prose">{row.policy_terms ?? text('No policies recorded.', 'Hakuna sera zilizorekodiwa.')}</p><Hint>{text('Recorded credentials and verification do not establish an independent review or a safety guarantee.', 'Sifa na uthibitisho uliorekodiwa havithibitishi ukaguzi huru wala dhamana ya usalama.')}</Hint></> : <p>{text('A quote is not member acceptance or proof of payment. Member contacts, request descriptions and exact locations stay private in this view.', 'Bei iliyotolewa si kukubali kwa mwanachama wala uthibitisho wa malipo. Mawasiliano, maelezo ya ombi na mahali halisi hubaki siri hapa.')}</p>}
  </Panel></div>
 </section>;
}
