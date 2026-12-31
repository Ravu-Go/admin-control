import { ActionToast } from '../../design/ActionToast';
import { CategoriesPanel } from './CategoriesPanel';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Popover } from '@base-ui/react/popover';
import { deleteAllDeletedPartners, deletePartnerPermanently, loadPartners, loadShops, runPartnerStep, type ConsoleShop, type Partner, type PartnerShopLink } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, Panel, StatusBadge, type ConfirmedCommand } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { RowActions } from '../../design/RowActions';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { Tabs, TabPanel, useQueryChoice } from '../../design/Tabs';
import { Pager } from '../administration/ListToolbar';
import { DeleteShopButton } from './DeleteShopButton';
import { OfferDirectory, Onboarding, RedemptionList } from './OffersPanels';
import { failureMessage, partnerStatusLabel, statusLabel, statusTone, useCopy, useExpiry, type Text } from './partner-copy';
import './Partners.css';

const views = ['partners', 'offers', 'redemptions', 'onboarding', 'categories', 'deleted', 'shops'] as const;
type LifecycleAction = 'suspend' | 'reinstate' | 'archive' | 'erase';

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
        items={views.map(id => ({ id, label: ({ partners: text('Partners', 'Washirika'), offers: text('Offers', 'Ofa'), redemptions: text('Redemptions', 'Matumizi'), onboarding: text('Onboarding', 'Uandikishaji'), categories: text('Categories', 'Makundi'), deleted: text('Deleted', 'Zilizofutwa'), shops: text('Merchant shops', 'Maduka ya wafanyabiashara') })[id] }))}/>}/>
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
  // Restoring or permanently deleting a deleted partner is for a Super Administrator only; the server enforces it too.
  const superAdmin = session?.is_super_admin === true && permissions.includes('access.manage') && permissions.includes('access.approve');
  const [erasing, setErasing] = useState<{ partner: Partner; command: ConfirmedCommand } | null>(null);
  // Delete all opens on the total shown, and that total stands in for a record version: if it moves, the confirmation goes stale.
  const [clearing, setClearing] = useState<{ total: number; command?: ConfirmedCommand } | null>(null);
  const status = ({ partners: undefined, deleted: 'archived' } as const)[view];
  const result = useQuery({ queryKey: ['partners', view, page], queryFn: ({ signal }) => loadPartners({ page, ...(status ? { status } : {}) }, signal), retry: false });
  useExpiry(result.error);
  const actionLabel = (kind: LifecycleAction, partner: Partner) => kind === 'archive' ? text('Delete…', 'Futa…') : kind === 'erase' ? text('Delete permanently…', 'Futa kabisa…')
    : kind === 'suspend' ? text('Disable…', 'Zima…') : partner.status === 'archived' ? text('Restore…', 'Rejesha…') : text('Enable…', 'Washa…');
  const columns: ColumnDef<Partner>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <PartnerIdentity partner={row.original}/> },
    { id: 'shop', header: text('Shop', 'Duka'), cell: ({ row }) => <PartnerShops partner={row.original}/> },
    { id: 'category', header: text('Business type', 'Aina ya biashara'), cell: ({ row }) => row.original.category },
    { id: 'listing', header: text('Listing', 'Uorodheshaji'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={partnerStatusLabel(row.original.status, text)}/> },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => {
      const partner = row.original;
      const lifecycle: LifecycleAction[] = partner.status === 'archived' ? (superAdmin ? ['reinstate', 'erase'] : [])
        : !canApprove ? [] : [partner.status === 'suspended' ? 'reinstate' : 'suspend', 'archive'];
      return <PartnerRowActions partner={partner} canEdit={canManage && partner.status !== 'archived'} lifecycle={lifecycle} label={kind => actionLabel(kind, partner)}
        onLifecycle={kind => { setNotice(''); setAction({ partner, kind }); }}/>;
    } },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const title = (kind: LifecycleAction, partner: Partner) => `${({
    suspend: text('Disable partner · hidden from members until enabled', 'Zima mshirika · atafichwa kwa wanachama hadi awashwe'),
    archive: text('Delete partner · archived, history kept', 'Futa mshirika · atahifadhiwa, historia itabaki'),
    erase: text('Delete partner permanently · cannot be undone', 'Futa mshirika kabisa · haiwezi kutenguliwa'),
    reinstate: partner.status === 'archived' ? text('Restore partner · returns as a draft', 'Rejesha mshirika · atarudi kama rasimu')
      : text('Enable partner · returns to its earlier status if nothing changed', 'Washa mshirika · atarudi hali yake ya awali ikiwa hakuna kilichobadilika'),
  })[kind]} · ${partner.name}`;
  const total = result.data.meta.pagination.total;
  const clearTitle = (count: number) => text(`Delete all ${count} deleted partners permanently · cannot be undone · partners with offers are kept`,
    `Futa kabisa washirika wote ${count} waliofutwa · haiwezi kutenguliwa · wenye ofa watabaki`);
  const cleared = ({ deleted, kept }: { deleted: number; kept: number }) => [
    text(`Partners deleted permanently: ${deleted}.`, `Washirika waliofutwa kabisa: ${deleted}.`),
    ...(kept ? [text(`Kept because they have offers, offer drafts or offer requests: ${kept}.`, `Waliobaki kwa sababu wana ofa, rasimu za ofa au maombi ya ofa: ${kept}.`)] : []),
  ].join(' ');
  return <Panel className="partner-directory" title={({ partners: text('Partner directory', 'Orodha ya washirika'), deleted: text('Deleted partners', 'Washirika waliofutwa') })[view]}
    info={view === 'deleted' ? <><p>{text('Deleted partners are archived: hidden from members and the directory, with their history kept. Restore brings one back as a draft that must be approved again.', 'Washirika waliofutwa huhifadhiwa: hufichwa kwa wanachama na kwenye orodha, historia yao ikibaki. Kurejesha humrudisha kama rasimu inayohitaji kuidhinishwa tena.')}</p>
        <p>{text('Only a Super Administrator can restore a deleted partner or delete it permanently. Permanent deletion removes the partner, its locations and licence files for good; a partner with offers cannot be deleted permanently.', 'Msimamizi Mkuu pekee ndiye anaweza kurejesha mshirika aliyefutwa au kumfuta kabisa. Kufuta kabisa huondoa mshirika, maeneo yake na faili za leseni milele; mshirika mwenye ofa hawezi kufutwa kabisa.')}</p>
        {superAdmin && <p>{text('Delete all does the same for every partner in this list and keeps the ones with offers.', 'Futa wote hufanya hivyo kwa kila mshirika kwenye orodha hii na kuwabakiza wenye ofa.')}</p>}</>
      : <><p>{text('Partner identity, consent, contacts, TIN, licence and copy are verified before publication.', 'Utambulisho, ridhaa, mawasiliano, TIN, leseni na maandishi huthibitishwa kabla ya kuchapisha.')}</p>
        <p>{text('Disable hides a partner from members; Enable restores it. Delete archives it and keeps its history.', 'Kuzima humficha mshirika kwa wanachama; kuwasha humrejesha. Kufuta humhifadhi na kubakiza historia yake.')}</p></>}>
    {notice && <ActionToast message={notice}/>}
    {view === 'deleted' && superAdmin && total > 0 && <div className="partner-directory-tools">
      <Button kind="danger" onClick={() => { setNotice(''); setClearing({ total }); }}>{text('Delete all permanently…', 'Futa wote kabisa…')}</Button>
    </div>}
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{total} {text('partners', 'washirika')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
    {action && <ConfirmDialog key={`${action.partner.id}-${action.kind}`} title={title(action.kind, action.partner)} confirmKind={action.kind === 'archive' || action.kind === 'erase' ? 'danger' : 'primary'}
      version={action.partner.version} currentVersion={result.data.data.find(partner => partner.id === action.partner.id)?.version ?? -1} canConfirm={action.partner.status === 'archived' ? superAdmin : canApprove}
      onCancel={() => setAction(null)} onConfirm={async confirmation => {
        if (action.kind === 'erase') { setErasing({ partner: action.partner, command: confirmation }); setAction(null); return; }
        try {
          const updated = await runPartnerStep(action.partner.id, { step: action.kind as Exclude<LifecycleAction, 'erase'>, body: { version: confirmation.version, confirmed: true, reason: confirmation.reason } }, confirmation.idempotencyKey);
          setNotice(`${updated.name}: ${partnerStatusLabel(updated.status, text)}. ${action.kind === 'archive' ? text('Find it under Deleted.', 'Mtafute chini ya Zilizofutwa.') : ''}`.trim());
        } catch (failure) {
          setNotice(failureMessage(failure, text));
        }
        setAction(null);
        client.removeQueries({ queryKey: ['partner', action.partner.id] });
        await client.invalidateQueries({ queryKey: ['partners'] });
      }}/>}
    {clearing && !clearing.command && <ConfirmDialog title={clearTitle(clearing.total)} confirmKind="danger" version={clearing.total} currentVersion={total} canConfirm={superAdmin}
      onCancel={() => setClearing(null)} onConfirm={async command => setClearing({ total: clearing.total, command })}/>}
    {clearing?.command && <CriticalActionDialog action="access.manage" actionLabel={clearTitle(clearing.total)}
      contextKey={JSON.stringify(['partners', 'delete-all', clearing.command])} onCancel={() => setClearing(null)} onVerified={() => {
        const { total: expected, command } = clearing;
        setClearing(null);
        if (!command) return;
        void (async () => {
          try {
            setNotice(cleared(await deleteAllDeletedPartners({ expected_count: expected, confirmed: true, reason: command.reason }, command.idempotencyKey)));
          } catch (failure) {
            setNotice(failureMessage(failure, text));
          }
          client.removeQueries({ queryKey: ['partner'] });
          setPage(1);
          await client.invalidateQueries({ queryKey: ['partners'] });
        })();
      }}/>}
    {erasing && <CriticalActionDialog action="access.manage" actionLabel={title('erase', erasing.partner)}
      contextKey={JSON.stringify(['partners', erasing.partner.id, erasing.command])} onCancel={() => setErasing(null)} onVerified={() => {
        const { partner, command } = erasing;
        setErasing(null);
        void (async () => {
          try {
            await deletePartnerPermanently(partner.id, { version: command.version, confirmed: true, reason: command.reason }, command.idempotencyKey);
            setNotice(`${partner.name}: ${text('deleted permanently.', 'amefutwa kabisa.')}`);
          } catch (failure) {
            setNotice(failureMessage(failure, text));
          }
          client.removeQueries({ queryKey: ['partner', partner.id] });
          await client.invalidateQueries({ queryKey: ['partners'] });
        })();
      }}/>}
  </Panel>;
}

/**
 * The ways in (shop and profile) and Edit sit in the row as icon buttons; enabling, disabling and deleting sit
 * behind "…" so a row reads as "look" before "change". Delete comes last, after a divider.
 */
function PartnerRowActions({ partner, canEdit, lifecycle, label, onLifecycle }: {
  partner: Partner; canEdit: boolean; lifecycle: LifecycleAction[]; label: (kind: LifecycleAction) => string; onLifecycle: (kind: LifecycleAction) => void;
}) {
  const { text } = useCopy();
  const id = encodeURIComponent(partner.id);
  const shop = partner.shops[0] ?? partner.shop;
  const profile = partner.status === 'pending' ? text('Review listing', 'Kagua uorodheshaji') : text('View profile', 'Tazama wasifu');
  const viewShop = text('View shop', 'Tazama duka');
  return <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={partner.name}
    primary={[
      shop ? { label: viewShop, icon: 'market', to: `/partners/shops/${encodeURIComponent(shop.id)}`, name: `${viewShop} ${shop.name}` }
        : { label: text('No shop linked', 'Hakuna duka'), icon: 'market', disabled: true },
      { label: profile, icon: 'eye', to: `/partners/${id}` },
      { label: text('Edit details', 'Hariri taarifa'), icon: 'edit', to: `/partners/${id}/edit`, hidden: !canEdit },
    ]}
    more={lifecycle.map(kind => ({ label: label(kind), icon: kind === 'archive' || kind === 'erase' ? 'trash' : kind === 'suspend' ? 'pause' : 'restore', danger: kind === 'archive' || kind === 'erase', onClick: () => onLifecycle(kind) }))}/>;
}

/** The person behind the partner first, then the business name when it differs from the shop, then the masked email. */
function PartnerIdentity({ partner }: { partner: Partner }) {
  const { text } = useCopy();
  const owner = partner.owner;
  const shop = (partner.shops[0] ?? partner.shop)?.name;
  if (!owner) return <div className="partner-identity"><strong>{partner.name}</strong><span>{partner.contact_masked}</span></div>;
  return <div className="partner-identity">
    <strong>{owner.name}</strong>
    {partner.name !== owner.name && partner.name !== shop && <span>{partner.name}</span>}
    <span>{owner.email_masked ?? text('No email on file', 'Hakuna barua pepe')}</span>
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
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  // A shop deleted from its own page returns here with the outcome.
  const [notice, setNotice] = useState(((useLocation().state as { notice?: string } | null)?.notice) ?? '');
  const result = useQuery({ queryKey: ['shops', page], queryFn: ({ signal }) => loadShops({ page }, signal), retry: false });
  useExpiry(result.error);
  const columns: ColumnDef<ConsoleShop>[] = [
    { id: 'shop', header: text('Shop', 'Duka'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'category', header: text('Business type', 'Aina ya biashara'), cell: ({ row }) => row.original.business_category },
    { id: 'registration', header: text('TIN & licence', 'TIN na leseni'), cell: ({ row }) => row.original.tin && row.original.business_licence_number
      ? <StatusBadge status="success" label={text('On file', 'Zipo')}/> : <StatusBadge status="danger" label={text('Missing', 'Hazipo')}/> },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={row.original.status === 'pending' ? text('Awaiting review', 'Inasubiri ukaguzi') : statusLabel(row.original.status, text)}/> },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.name}
      primary={[{ label: text('Review shop', 'Kagua duka'), icon: 'eye', to: `/partners/shops/${encodeURIComponent(row.original.id)}` }]}>
      <DeleteShopButton compact shop={row.original} busy={result.isFetching} onDeleted={message => {
        setNotice(message);
        void client.invalidateQueries({ queryKey: ['shops'] });
        void client.invalidateQueries({ queryKey: ['partners'] });
      }}/>
    </RowActions> },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  return <Panel title={text('Merchant shops', 'Maduka ya wafanyabiashara')} info={<p>{text('Merchants register shops in the app. Pending shops are listed first, oldest first.', 'Wafanyabiashara husajili maduka kwenye programu. Maduka yanayosubiri yanaonyeshwa kwanza, ya zamani kwanza.')}</p>}>
    {notice && <ActionToast message={notice}/>}
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <p className="muted">{result.data.meta.pagination.total} {text('shops', 'maduka')}</p>
    <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
  </Panel>;
}
