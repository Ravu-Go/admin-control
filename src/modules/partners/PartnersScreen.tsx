import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadPartners, loadShops, type ConsoleShop, type Partner } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { Tabs, TabPanel, useQueryChoice } from '../../design/Tabs';
import { Pager } from '../administration/ListToolbar';
import { statusLabel, statusTone, useCopy, useExpiry, type Text } from './partner-copy';
import './Partners.css';

const views = ['partners', 'pending', 'shops'] as const;

export function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  const { text } = useCopy();
  const denied = error instanceof StaffAuthError && error.status === 403;
  return <Panel title={denied ? text('Access unavailable', 'Ufikiaji haupatikani') : text('Partners unavailable', 'Washirika hawapatikani')}>
    <p role="alert">{denied ? text('Your permissions do not allow this view.', 'Ruhusa zako haziruhusu mwonekano huu.') : text('The current record could not be loaded. Reconnect and try again.', 'Rekodi ya sasa haikuweza kupakiwa. Unganisha tena na ujaribu.')}</p>
    <Button kind="secondary" onClick={retry}>{text('Reload', 'Pakia tena')}</Button>
  </Panel>;
}

const pagerLabels = (text: Text) => ({ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') });

export function PartnersScreen() {
  const { text } = useCopy();
  const { session } = useStaffSession();
  const navigate = useNavigate();
  const [view, setView] = useQueryChoice('view', views, 'partners');
  const canManage = !!session?.permissions.includes('marketplace.manage');
  return <div className="partners-screen">
    <PageHeader title={text('Partners & offers', 'Washirika na ofa')} subtitle={text('Marketplace partners and merchant shops · TIN and business licence are required for every business', 'Washirika wa soko na maduka · TIN na leseni ya biashara zinahitajika kwa kila biashara')}
      action={canManage ? <Button onClick={() => navigate('/partners/new')}>{text('Add partner…', 'Ongeza mshirika…')}</Button> : undefined}
      tabs={<Tabs label={text('Partner views', 'Mionekano ya washirika')} idPrefix="partners" value={view} onChange={value => setView(value as typeof view)}
        items={views.map(id => ({ id, label: ({ partners: text('Partners', 'Washirika'), pending: text('Awaiting review', 'Zinasubiri ukaguzi'), shops: text('Merchant shops', 'Maduka ya wafanyabiashara') })[id] }))}/>}/>
    <TabPanel id={view} idPrefix="partners">{view === 'shops' ? <ShopDirectory/> : <PartnerDirectory key={view} pending={view === 'pending'}/>}</TabPanel>
  </div>;
}

function PartnerDirectory({ pending }: { pending: boolean }) {
  const { text } = useCopy();
  const [page, setPage] = useState(1);
  const result = useQuery({ queryKey: ['partners', pending, page], queryFn: ({ signal }) => loadPartners({ page, ...(pending ? { status: 'pending' as const } : {}) }, signal), retry: false });
  useExpiry(result.error);
  const columns: ColumnDef<Partner>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'category', header: text('Category', 'Aina'), cell: ({ row }) => row.original.category },
    { id: 'locations', header: text('Locations', 'Maeneo'), cell: ({ row }) => row.original.locations.length },
    { id: 'listing', header: text('Listing', 'Uorodheshaji'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={statusLabel(row.original.status, text)}/> },
    { id: 'action', header: text('Action', 'Hatua'), cell: ({ row }) => {
      const label = row.original.status === 'pending' ? text('Review listing', 'Kagua uorodheshaji') : row.original.status === 'draft' ? text('Edit draft', 'Hariri rasimu') : text('Open partner', 'Fungua mshirika');
      // The accessible name starts with the visible text so speech-input users can say what they see.
      return <Link to={`/partners/${encodeURIComponent(row.original.id)}`} aria-label={`${label} ${row.original.name}`}>{label}</Link>;
    } },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  return <Panel title={pending ? text('Awaiting independent review', 'Zinasubiri ukaguzi huru') : text('Partner directory', 'Orodha ya washirika')}
    info={<p>{text('Partner identity, consent, contacts, TIN, licence and copy are verified before publication.', 'Utambulisho, ridhaa, mawasiliano, TIN, leseni na maandishi huthibitishwa kabla ya kuchapisha.')}</p>}>
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{result.data.meta.pagination.total} {text('partners', 'washirika')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
  </Panel>;
}

function ShopDirectory() {
  const { text } = useCopy();
  const [page, setPage] = useState(1);
  const result = useQuery({ queryKey: ['shops', page], queryFn: ({ signal }) => loadShops({ page }, signal), retry: false });
  useExpiry(result.error);
  const columns: ColumnDef<ConsoleShop>[] = [
    { id: 'shop', header: text('Shop', 'Duka'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'category', header: text('Category', 'Aina'), cell: ({ row }) => row.original.business_category },
    { id: 'registration', header: text('TIN & licence', 'TIN na leseni'), cell: ({ row }) => row.original.tin && row.original.business_licence_number
      ? <StatusBadge status="success" label={text('On file', 'Zipo')}/> : <StatusBadge status="danger" label={text('Missing', 'Hazipo')}/> },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={row.original.status === 'pending' ? text('Awaiting review', 'Inasubiri ukaguzi') : statusLabel(row.original.status, text)}/> },
    { id: 'action', header: text('Action', 'Hatua'), cell: ({ row }) => <Link to={`/partners/shops/${encodeURIComponent(row.original.id)}`} aria-label={`${text('Review shop', 'Kagua duka')} ${row.original.name}`}>{text('Review shop', 'Kagua duka')}</Link> },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  return <Panel title={text('Merchant shops', 'Maduka ya wafanyabiashara')} info={<p>{text('Merchants register shops in the app. Pending shops are listed first, oldest first.', 'Wafanyabiashara husajili maduka kwenye programu. Maduka yanayosubiri yanaonyeshwa kwanza, ya zamani kwanza.')}</p>}>
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{result.data.meta.pagination.total} {text('shops', 'maduka')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
  </Panel>;
}
