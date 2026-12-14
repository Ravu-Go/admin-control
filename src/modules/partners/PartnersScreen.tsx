import { CategoriesPanel } from './CategoriesPanel';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Popover } from '@base-ui/react/popover';
import { Menu } from '@base-ui/react/menu';
import { loadPartners, loadShops, runPartnerStep, type ConsoleShop, type Partner, type PartnerShopLink } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, Panel, StatusBadge } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { Icon } from '../../design/Icon';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { Tabs, TabPanel, useQueryChoice } from '../../design/Tabs';
import { Pager } from '../administration/ListToolbar';
import { OfferDirectory, Onboarding, RedemptionList } from './OffersPanels';
import { failureMessage, partnerStatusLabel, statusLabel, statusTone, useCopy, useExpiry, type Text } from './partner-copy';
import './Partners.css';

const views = ['partners', 'offers', 'redemptions', 'onboarding', 'categories', 'deleted', 'shops'] as const;
type LifecycleAction = 'suspend' | 'reinstate' | 'archive';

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
        items={views.map(id => ({ id, label: ({ partners: text('Partners', 'Washirika'), offers: text('Offers', 'Ofa'), redemptions: text('Redemptions', 'Matumizi'), onboarding: text('Onboarding', 'Uandikishaji'), categories: text('Categories', 'Aina'), deleted: text('Deleted', 'Zilizofutwa'), shops: text('Merchant shops', 'Maduka ya wafanyabiashara') })[id] }))}/>}/>
    <TabPanel id={view} idPrefix="partners">{view === 'shops' ? <ShopDirectory/> : view === 'offers' ? <OfferDirectory/> : view === 'redemptions' ? <RedemptionList/>
      : view === 'onboarding' ? <Onboarding/> : view === 'categories' ? <CategoriesPanel/> : view === 'deleted' ? <DeletedDirectory/> : <PartnerDirectory view="partners"/>}</TabPanel>
  </div>;
}

const deletedKinds = ['partners', 'offers'] as const;

function DeletedDirectory() {
  const { text } = useCopy();
  const [kind, setKind] = useQueryChoice('deleted_kind', deletedKinds, 'partners');
  return <>
    <Tabs idPrefix="deleted-marketplace" label={text('Deleted marketplace records', 'Rekodi za soko zilizofutwa')} value={kind}
      onChange={value => setKind(value as typeof kind)} items={[
        { id: 'partners', label: text('Deleted partners', 'Washirika waliofutwa') },
        { id: 'offers', label: text('Deleted offers', 'Ofa zilizofutwa') },
      ]}/>
    <TabPanel idPrefix="deleted-marketplace" id={kind}>{kind === 'offers' ? <OfferDirectory deleted/> : <PartnerDirectory view="deleted"/>}</TabPanel>
  </>;
}

function PartnerDirectory({ view }: { view: 'partners' | 'deleted' }) {
  const { text } = useCopy();
  const { session } = useStaffSession();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<{ partner: Partner; kind: LifecycleAction } | null>(null);
  const [notice, setNotice] = useState('');
  const permissions = session?.permissions ?? [];
  const canManage = permissions.includes('marketplace.manage');
  const canApprove = permissions.includes('marketplace.approve');
  const status = ({ partners: undefined, deleted: 'archived' } as const)[view];
  const result = useQuery({ queryKey: ['partners', view, page], queryFn: ({ signal }) => loadPartners({ page, ...(status ? { status } : {}) }, signal), retry: false });
  useExpiry(result.error);
  const actionLabel = (kind: LifecycleAction, partner: Partner) => kind === 'archive' ? text('Delete…', 'Futa…')
    : kind === 'suspend' ? text('Disable…', 'Zima…') : partner.status === 'archived' ? text('Reinstate…', 'Rejesha…') : text('Enable…', 'Washa…');
  const columns: ColumnDef<Partner>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <PartnerIdentity partner={row.original}/> },
    { id: 'shop', header: text('Shop', 'Duka'), cell: ({ row }) => <PartnerShops partner={row.original}/> },
    { id: 'category', header: text('Business category', 'Aina ya biashara'), cell: ({ row }) => row.original.category },
    { id: 'listing', header: text('Listing', 'Uorodheshaji'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={partnerStatusLabel(row.original.status, text)}/> },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => {
      const partner = row.original;
      const lifecycle: LifecycleAction[] = !canApprove ? [] : partner.status === 'archived' ? ['reinstate'] : [partner.status === 'suspended' ? 'reinstate' : 'suspend', 'archive'];
      return <PartnerRowActions partner={partner} canEdit={canManage && partner.status !== 'archived'} lifecycle={lifecycle} label={kind => actionLabel(kind, partner)}
        onLifecycle={kind => { setNotice(''); setAction({ partner, kind }); }}/>;
    } },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const title = (kind: LifecycleAction, partner: Partner) => `${({
    suspend: text('Disable partner · hidden from members until enabled', 'Zima mshirika · atafichwa kwa wanachama hadi awashwe'),
    archive: text('Delete partner · archived, history kept', 'Futa mshirika · atahifadhiwa, historia itabaki'),
    reinstate: partner.status === 'archived' ? text('Reinstate partner · returns as a draft', 'Rejesha mshirika · atarudi kama rasimu')
      : text('Enable partner · returns to its earlier status if nothing changed', 'Washa mshirika · atarudi hali yake ya awali ikiwa hakuna kilichobadilika'),
  })[kind]} · ${partner.name}`;
  return <Panel className="partner-directory" title={({ partners: text('Partner directory', 'Orodha ya washirika'), deleted: text('Deleted partners', 'Washirika waliofutwa') })[view]}
    info={view === 'deleted' ? <p>{text('Deleted partners are archived: hidden from members and the directory, with their history kept. Reinstate brings one back as a draft that must be approved again.', 'Washirika waliofutwa huhifadhiwa: hufichwa kwa wanachama na kwenye orodha, historia yao ikibaki. Kurejesha humrudisha kama rasimu inayohitaji kuidhinishwa tena.')}</p>
      : <><p>{text('Partner identity, consent, contacts, TIN, licence and copy are verified before publication.', 'Utambulisho, ridhaa, mawasiliano, TIN, leseni na maandishi huthibitishwa kabla ya kuchapisha.')}</p>
        <p>{text('Disable hides a partner from members; Enable restores it. Delete archives it and keeps its history.', 'Kuzima humficha mshirika kwa wanachama; kuwasha humrejesha. Kufuta humhifadhi na kubakiza historia yake.')}</p></>}>
    {notice && <p role="status" className="partner-notice">{notice}</p>}
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{result.data.meta.pagination.total} {text('partners', 'washirika')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
    {action && <ConfirmDialog key={`${action.partner.id}-${action.kind}`} title={title(action.kind, action.partner)} confirmKind={action.kind === 'archive' ? 'danger' : 'primary'}
      version={action.partner.version} currentVersion={result.data.data.find(partner => partner.id === action.partner.id)?.version ?? -1} canConfirm={canApprove}
      onCancel={() => setAction(null)} onConfirm={async confirmation => {
        try {
          const updated = await runPartnerStep(action.partner.id, { step: action.kind, body: { version: confirmation.version, confirmed: true, reason: confirmation.reason } }, confirmation.idempotencyKey);
          setNotice(`${updated.name}: ${partnerStatusLabel(updated.status, text)}. ${action.kind === 'archive' ? text('Find it under Deleted.', 'Mtafute chini ya Zilizofutwa.') : ''}`.trim());
        } catch (failure) {
          setNotice(failureMessage(failure, text));
        }
        setAction(null);
        client.removeQueries({ queryKey: ['partner', action.partner.id] });
        await client.invalidateQueries({ queryKey: ['partners'] });
      }}/>}
  </Panel>;
}

/**
 * Two ways in, side by side: the merchant's shop (what the merchant registered) and the business profile (what members see).
 * Changing or retiring the partner is one step further away, under Manage, so a row reads as "look" before "change".
 * Accessible names start with the visible text so speech-input users can say what they see.
 */
function PartnerRowActions({ partner, canEdit, lifecycle, label, onLifecycle }: {
  partner: Partner; canEdit: boolean; lifecycle: LifecycleAction[]; label: (kind: LifecycleAction) => string; onLifecycle: (kind: LifecycleAction) => void;
}) {
  const { text } = useCopy();
  const id = encodeURIComponent(partner.id);
  const shop = partner.shops[0] ?? partner.shop;
  const profile = partner.status === 'pending' ? text('Review listing', 'Kagua uorodheshaji') : text('View profile', 'Tazama wasifu');
  const viewShop = text('View shop', 'Tazama duka');
  const destructive = lifecycle.filter(kind => kind === 'archive');
  const reversible = lifecycle.filter(kind => kind !== 'archive');
  const manage = canEdit || lifecycle.length > 0;
  return <div className="partner-row-actions">
    <div className="partner-row-views">
      {shop ? <Link className="partner-view-link" to={`/partners/shops/${encodeURIComponent(shop.id)}`} aria-label={`${viewShop} ${shop.name}`}><Icon name="market" size={16}/>{viewShop}</Link>
        : <span className="partner-view-link is-unavailable"><Icon name="market" size={16}/>{text('No shop', 'Hakuna duka')}</span>}
      <Link className="partner-view-link is-profile" to={`/partners/${id}`} aria-label={`${profile} ${partner.name}`}><Icon name="doc" size={16}/>{profile}</Link>
    </div>
    {manage && <Menu.Root>
      <Menu.Trigger className="partner-manage-trigger" aria-label={`${text('Manage', 'Simamia')} ${partner.name}`}>
        {text('Manage', 'Simamia')}<svg className="partner-manage-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </Menu.Trigger>
      <Menu.Portal><Menu.Positioner className="partner-manage-positioner" sideOffset={6} align="end"><Menu.Popup className="partner-manage-popup">
        {canEdit && <Menu.LinkItem className="partner-manage-item" render={<Link to={`/partners/${id}/edit`}/>}>{text('Edit details', 'Hariri taarifa')}</Menu.LinkItem>}
        {reversible.map(kind => <Menu.Item key={kind} className="partner-manage-item" onClick={() => onLifecycle(kind)}>{label(kind)}</Menu.Item>)}
        {destructive.length > 0 && (canEdit || reversible.length > 0) && <Menu.Separator className="partner-manage-separator"/>}
        {destructive.map(kind => <Menu.Item key={kind} className="partner-manage-item is-danger" onClick={() => onLifecycle(kind)}>{label(kind)}</Menu.Item>)}
      </Menu.Popup></Menu.Positioner></Menu.Portal>
    </Menu.Root>}
  </div>;
}

/** Name first, then the merchant behind it. Email is masked like every console list; passwords are never sent to the console. */
function PartnerIdentity({ partner }: { partner: Partner }) {
  const { text } = useCopy();
  const owner = partner.owner;
  return <div className="partner-identity">
    <strong>{partner.name}</strong>
    {owner ? <>
      {owner.name !== partner.name && <span>{owner.name}</span>}
      <span>{owner.email_masked ?? text('No email on file', 'Hakuna barua pepe')}</span>
    </> : <span>{partner.contact_masked}</span>}
  </div>;
}

/** The linked shop's name (View shop opens it), and when the merchant runs more than one, the rest on hover, focus or tap. */
function PartnerShops({ partner }: { partner: Partner }) {
  const { text } = useCopy();
  const shops = partner.shops.length ? partner.shops : partner.shop ? [partner.shop] : [];
  const first = shops[0];
  if (!first) return <span className="muted">{text('No shop linked', 'Hakuna duka')}</span>;
  const link = (shop: PartnerShopLink) => `/partners/shops/${encodeURIComponent(shop.id)}`;
  return <div className="partner-shop-cell">
    <span className="partner-shop-name">{first.name}</span>
    {shops.length > 1 && <Popover.Root>
      <Popover.Trigger openOnHover delay={150} className="partner-shop-more">
        +{shops.length - 1}{' '}<span className="visually-hidden">{text('more: all', 'zaidi: maduka yote')} {shops.length} {text('shops of', 'ya')} {partner.name}</span>
      </Popover.Trigger>
      <Popover.Portal><Popover.Positioner sideOffset={6} align="start"><Popover.Popup className="partner-shop-popup">
        <Popover.Title render={<h4/>}>{shops.length} {text('shops', 'maduka')}</Popover.Title>
        <ul>{shops.map(shop => <li key={shop.id}><Link to={link(shop)}>{shop.name}<StatusBadge status={statusTone(shop.status)} label={shop.status === 'pending' ? text('Awaiting review', 'Inasubiri ukaguzi') : statusLabel(shop.status, text)}/></Link></li>)}</ul>
      </Popover.Popup></Popover.Positioner></Popover.Portal>
    </Popover.Root>}
  </div>;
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
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{result.data.meta.pagination.total} {text('shops', 'maduka')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
  </Panel>;
}
