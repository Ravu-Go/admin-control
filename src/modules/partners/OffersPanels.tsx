import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadOffers, loadPartners, loadRedemptions, loadShops, type Audience, type ConsoleOffer, type ConsoleRedemption, type ConsoleShop, type Partner } from '../../api/partners';
import { Panel, StatusBadge, Hint } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { ListToolbar, Pager } from '../administration/ListToolbar';
import { blockerLabel, eatDate, statusLabel, useCopy, useExpiry, type Text } from './partner-copy';
import { Failure } from './PartnersScreen';
import { useStaffSession } from '../../app/StaffSession';
import { archiveGovernedOffer, pauseGovernedOffer, type OfferPublication } from '../../api/offer-governance';
import { ProtectedOfferAction } from './ProtectedOfferAction';
import { DeleteShopButton } from './DeleteShopButton';
import { MerchantAccountsTable, MerchantRegistrationsTable, useMerchantAccounts, useMerchantRegistrations } from './MerchantRegistrations';
import { RowActions } from '../../design/RowActions';

const pagerLabels = (text: Text) => ({ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') });
const money = (minor: number) => { const value = BigInt(minor); const cents = value % 100n; return `TZS ${(value / 100n).toLocaleString('en-GB')}${cents ? '.' + String(cents).padStart(2, '0') : ''}`; };
const partnerLink = (id: string, name: string) => <Link to={`/partners/${encodeURIComponent(id)}`}>{name}</Link>;

/** Waits until typing pauses before the search reaches the server. */
function useSettled(value: string, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value.trim()), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

function audienceLabel(audience: Audience, text: Text) {
  return { all: text('Clients and drivers', 'Wateja na madereva'), clients: text('Clients', 'Wateja'), drivers: text('Drivers', 'Madereva') }[audience];
}

/** Search plus the Clients / Drivers filter shared by the offer and redemption lists. */
function useListControls(text: Text, placeholder: string) {
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const q = useSettled(query);
  // A new search or audience starts again from page 1.
  const key = `${q}|${audience}`;
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;
  const setPage = (next: number) => setPaging({ key, page: next });
  const toolbar = (count: string) => <ListToolbar count={count}
    search={{ label: text('Search', 'Tafuta'), value: query, onChange: setQuery, placeholder, clearLabel: text('Clear search', 'Futa utafutaji') }}
    filter={{ label: text('Audience', 'Walengwa'), value: audience, onChange: id => setAudience(id as Audience),
      options: [{ id: 'all', label: text('All', 'Wote') }, { id: 'clients', label: text('Clients', 'Wateja') }, { id: 'drivers', label: text('Drivers', 'Madereva') }] }}/>;
  return { page, setPage, q, audience, toolbar };
}

export function OfferDirectory({ deleted = false }: { deleted?: boolean } = {}) {
  const { text, sw } = useCopy();
  const controls = useListControls(text, text('Offer or partner', 'Ofa au mshirika'));
  const result = useQuery({ queryKey: ['offers', deleted, controls.page, controls.q, controls.audience], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadOffers({ page: controls.page, q: controls.q, audience: controls.audience, ...(deleted ? { status: 'deleted' } : {}) }, signal) });
  useExpiry(result.error);
  const tone = (status: ConsoleOffer['status']) => status === 'published' ? 'success' : status === 'suspended' ? 'danger' : 'neutral';
  const { session } = useStaffSession();
  const approve = session?.permissions.includes('marketplace.approve') ?? false;
  const client = useQueryClient();
  const canDelete = approve && session?.is_super_admin === true;
  const [action, setAction] = useState<{ offer: ConsoleOffer; kind: 'pause' | 'delete' } | null>(null);
  const columns: ColumnDef<ConsoleOffer>[] = [
    { id: 'offer', header: text('Offer', 'Ofa'), cell: ({ row }) => <strong>{sw ? row.original.title.sw : row.original.title.en}</strong> },
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <Link to={`/partners/${encodeURIComponent(row.original.partner_id)}/offers`}>{row.original.partner_name}</Link> },
    { id: 'audience', header: text('Audience', 'Walengwa'), cell: ({ row }) => audienceLabel(row.original.audience, text) },
    { id: 'runs', header: text('Runs', 'Muda'), cell: ({ row }) => `${eatDate(row.original.starts_at)} – ${eatDate(row.original.ends_at)}` },
    { id: 'redemptions', header: text('Redemptions', 'Matumizi'), cell: ({ row }) => {
      const { confirmed, pending } = row.original.redemptions;
      const limit = row.original.redemption_limit;
      return <span>{confirmed}{limit ? ` / ${limit}` : ''} {text('confirmed', 'yamethibitishwa')}{pending > 0 && <small className="muted"> · {pending} {text('awaiting', 'yanasubiri')}</small>}</span>;
    } },
    { id: 'savings', header: text('Confirmed savings', 'Akiba iliyothibitishwa'), cell: ({ row }) => money(row.original.confirmed_savings.amount_minor) },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <StatusBadge status={tone(row.original.status)}
      label={deleted ? text('Deleted', 'Imefutwa') : row.original.status === 'expired' ? text('Expired', 'Imeisha muda') : statusLabel(row.original.status, text)}/> },
    ...(deleted ? [
      { id: 'deleted_by', header: text('Deleted by', 'Aliyefuta'), cell: ({ row }: { row: { original: ConsoleOffer } }) =>
        row.original.deleted_by_name || (row.original.deleted_by ? text('Staff #', 'Mfanyakazi #') + row.original.deleted_by : text('Unavailable', 'Haipatikani')) },
      { id: 'deleted_at', header: text('Deleted on', 'Tarehe ya kufuta'), cell: ({ row }: { row: { original: ConsoleOffer } }) =>
        row.original.deleted_at ? eatDate(row.original.deleted_at) : '—' },
    ] : [
      { id: 'actions', header: text('Actions', 'Hatua'), cell: ({ row }: { row: { original: ConsoleOffer } }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')}
        subject={`#${row.original.id}`} primary={[
          { label: text('Pause…', 'Sitisha…'), icon: 'pause', hidden: !(row.original.status === 'published' && approve), onClick: () => setAction({ offer: row.original, kind: 'pause' }) },
          { label: text('Delete offer…', 'Futa ofa…'), icon: 'trash', danger: true, hidden: !canDelete, onClick: () => setAction({ offer: row.original, kind: 'delete' }) },
        ]}/> },
    ]),
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const { total, last_page } = result.data.meta.pagination;
  return <Panel title={deleted ? text('Deleted offers', 'Ofa zilizofutwa') : text('Offers by partner', 'Ofa za washirika')}
    info={deleted ? undefined : <><p>{text('Audience is who can use an offer: clients (riders), drivers, or both. Filtering by clients or drivers also lists offers open to both.', 'Walengwa ni wanaoweza kutumia ofa: wateja (abiria), madereva, au wote. Kuchuja kwa wateja au madereva huonyesha pia ofa za wote.')}</p>
      <p>{text('Only confirmed redemptions count toward savings. Offers past their end date show as Expired.', 'Matumizi yaliyothibitishwa pekee ndiyo huhesabiwa kwenye akiba. Ofa zilizopita tarehe ya mwisho huonyeshwa kuwa Imeisha muda.')}</p></>}>
    {controls.toolbar(`${total} ${text('offers', 'ofa')}`)}
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <Pager page={controls.page} last={last_page} onPage={controls.setPage} labels={pagerLabels(text)}/>
    {action && <ProtectedOfferAction title={action.kind === 'delete'
      ? text('Delete offer', 'Futa ofa') + ' · ' + (sw ? action.offer.title.sw : action.offer.title.en)
      : text('Pause offer #', 'Sitisha ofa #') + action.offer.id}
      permission="marketplace.approve" danger={action.kind === 'delete'} contextKey={[action.kind, action.offer.id, action.offer.version].join(':')}
      version={action.offer.version} currentVersion={result.data.data.find(offer => offer.id === action.offer.id)?.version ?? -1}
      valid={action.kind === 'delete' ? canDelete : approve && action.offer.status === 'published'}
      onCancel={() => setAction(null)} execute={async command => {
        if (action.kind === 'delete') {
          await archiveGovernedOffer(action.offer.id, command);
        } else {
          const publication: OfferPublication = { id: action.offer.id, version: action.offer.version, status: 'published' };
          await pauseGovernedOffer(publication, command);
        }
        setAction(null);
        await client.invalidateQueries({ queryKey: ['offers'] });
      }}/>}
  </Panel>;
}

export function RedemptionList({ partnerId, evidence = false }: { partnerId?: string; evidence?: boolean } = {}) {
  const { text, sw } = useCopy();
  const controls = useListControls(text, text('Offer or partner', 'Ofa au mshirika'));
  const result = useQuery({ queryKey: ['redemptions', partnerId ?? 'all', controls.page, controls.q, controls.audience], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadRedemptions({ page: controls.page, q: controls.q, audience: controls.audience, ...(partnerId ? { partner_id: partnerId } : {}) }, signal) });
  useExpiry(result.error);
  const status = (value: ConsoleRedemption['status']) => ({
    pending: { tone: 'pending', label: text('Awaiting confirmation', 'Inasubiri uthibitisho') },
    confirmed: { tone: 'success', label: text('Confirmed', 'Imethibitishwa') },
    rejected: { tone: 'danger', label: text('Rejected', 'Imekataliwa') },
    disputed: { tone: 'danger', label: text('Disputed', 'Inabishaniwa') },
  } as const)[value];
  const member = (value: ConsoleRedemption['member']) => {
    const kind = { client: text('Client', 'Mteja'), driver: text('Driver', 'Dereva'), other: text('Member', 'Mwanachama') }[value.kind];
    return value.label.startsWith('Deleted user') ? text(value.label, `Mtumiaji aliyefutwa ${value.account_id}`) : `${kind} ${value.account_id}`;
  };
  const columns: ColumnDef<ConsoleRedemption>[] = [
    { id: 'when', header: text('Redeemed', 'Ilitumika'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'member', header: text('Redeemed by', 'Imetumiwa na'), cell: ({ row }) => member(row.original.member) },
    { id: 'offer', header: text('Offer', 'Ofa'), cell: ({ row }) => <Link to={`/partners/redemptions/${encodeURIComponent(row.original.id)}`} aria-label={`${sw ? row.original.offer_title.sw : row.original.offer_title.en} · ${text('Review redemption', 'Kagua matumizi')} #${row.original.id}`}>{sw ? row.original.offer_title.sw : row.original.offer_title.en}</Link> },
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => partnerLink(row.original.partner_id, row.original.partner_name) },
    { id: 'saving', header: text('Saving', 'Akiba'), cell: ({ row }) => row.original.confirmed_savings ? money(row.original.confirmed_savings.amount_minor)
      : <span className="muted">{money(row.original.claimed_savings.amount_minor)} {text('claimed', 'imedaiwa')}</span> },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => { const value = status(row.original.status); return <StatusBadge status={value.tone} label={value.label}/>; } },
  ];
  const evidenceColumns: ColumnDef<ConsoleRedemption>[] = [
    { id: 'reference', header: text('Reference', 'Kumbukumbu'), cell: ({ row }) => <span className="redemption-reference"><Link to={`/partners/redemptions/${encodeURIComponent(row.original.id)}`}>#{row.original.id}</Link><small>{eatDate(row.original.created_at)}</small></span> },
    { id: 'member', header: text('Member', 'Mwanachama'), cell: ({ row }) => member(row.original.member) },
    { id: 'amounts', header: text('Quoted / paid · claimed', 'Bei / malipo · madai'), cell: ({ row }) => row.original.quoted_amount_minor == null || row.original.paid_amount_minor == null ? text('Not recorded', 'Haijarekodiwa') : `${money(row.original.quoted_amount_minor)} / ${money(row.original.paid_amount_minor)}` },
    { id: 'saving', header: text('Saving', 'Akiba'), cell: ({ row }) => row.original.confirmed_savings ? money(row.original.confirmed_savings.amount_minor) : <span className="muted">{text('Not counted', 'Haihesabiwi')}</span> },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <StatusBadge status={status(row.original.status).tone} label={status(row.original.status).label}/> },
    { id: 'evidence', header: text('Evidence', 'Ushahidi'), cell: ({ row }) => row.original.has_evidence ? text('File reference recorded', 'Kumbukumbu ya faili imerekodiwa') : text('No file reference', 'Hakuna kumbukumbu ya faili') },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const { total, last_page } = result.data.meta.pagination;
  return <Panel title={evidence ? text('Redemption evidence and savings', 'Ushahidi wa matumizi na akiba') : text('Redemptions', 'Matumizi ya ofa')}
    info={<><p>{text('Offers members redeemed at partners, newest first. Members appear only by type and account number; receipts stay private.', 'Ofa ambazo wanachama walitumia kwa washirika, mpya kwanza. Wanachama huonyeshwa kwa aina na namba ya akaunti pekee; risiti hubaki siri.')}</p>
      <p>{text('A saving counts once the redemption is confirmed; until then it shows as claimed.', 'Akiba huhesabiwa matumizi yakithibitishwa; hadi hapo huonyeshwa kama imedaiwa.')}</p></>}>
    {controls.toolbar(`${total} ${text('redemptions', 'matumizi')}`)}
    <DataTable rows={result.data.data} columns={evidence ? evidenceColumns : columns} scrollLabel={text('Redemption evidence table', 'Jedwali la ushahidi wa matumizi')} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}/>
    <Pager page={controls.page} last={last_page} onPage={controls.setPage} labels={pagerLabels(text)}/>
    {evidence && <Hint>{text('Only confirmed savings enter the value tracker. Pending claims do not increase totals. Open a reference to review its receipt and record an independent decision.', 'Akiba iliyothibitishwa pekee huingia kwenye jumla. Madai yanayosubiri hayaongezi jumla. Hati za ushahidi hubaki siri; jedwali hili haliidhinishi madai.')}</Hint>}
  </Panel>;
}

/** Partners and merchant shops that are not live yet, oldest first, with what each still needs. */
export function Onboarding() {
  const { text } = useCopy();
  const [page, setPage] = useState(1);
  const [shopPage, setShopPage] = useState(1);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const partners = useQuery({ queryKey: ['partners', 'onboarding', page], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadPartners({ page, status: 'onboarding' }, signal) });
  const shops = useQuery({ queryKey: ['shops', 'onboarding', shopPage], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadShops({ page: shopPage, status: 'onboarding' }, signal) });
  const registrations = useMerchantRegistrations();
  const accounts = useMerchantAccounts();
  useExpiry(partners.error ?? shops.error ?? registrations.query.error ?? accounts.query.error);
  const stage = (partner: Partner) => partner.status === 'pending' ? { tone: 'pending' as const, label: text('Awaiting approval', 'Inasubiri idhini') }
    : partner.status === 'approved' ? { tone: 'success' as const, label: text('Approved · ready to publish', 'Imeidhinishwa · tayari kuchapishwa') }
      : { tone: 'neutral' as const, label: text('Preparing', 'Inaandaliwa') };
  const next = (partner: Partner) => partner.status === 'pending' ? text('Independent approval by another staff member', 'Idhini huru ya mfanyakazi mwingine')
    : partner.status === 'approved' ? text('Publish the listing', 'Chapisha uorodheshaji')
      : partner.publish_blockers[0] ? blockerLabel(partner.publish_blockers[0], text) : text('Submit for approval', 'Wasilisha kwa idhini');
  const partnerColumns: ColumnDef<Partner>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'category', header: text('Business type', 'Aina ya biashara'), cell: ({ row }) => row.original.category },
    { id: 'documents', header: text('Documents', 'Hati'), cell: ({ row }) => {
      const parts = [row.original.business_licence_document && text('Partner licence', 'Leseni ya mshirika'), row.original.shop?.business_licence_document && text('Shop licence', 'Leseni ya duka')].filter(Boolean);
      return parts.length ? <span>{parts.join(' · ')}</span> : <span className="muted">{text('No licence yet', 'Bado hakuna leseni')}</span>;
    } },
    { id: 'added', header: text('Added', 'Iliongezwa'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'stage', header: text('Stage', 'Hatua'), cell: ({ row }) => { const value = stage(row.original); return <StatusBadge status={value.tone} label={value.label}/>; } },
    { id: 'next', header: text('Next step', 'Hatua inayofuata'), cell: ({ row }) => <span>{next(row.original)}{row.original.status === 'draft' && row.original.publish_blockers.length > 1
      && <small className="muted"> · {text(`${row.original.publish_blockers.length - 1} more`, `${row.original.publish_blockers.length - 1} zaidi`)}</small>}</span> },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.name}
      primary={[{ label: text('Review listing', 'Kagua uorodheshaji'), icon: 'eye', to: `/partners/${encodeURIComponent(row.original.id)}` }]}/> },
  ];
  const shopColumns: ColumnDef<ConsoleShop>[] = [
    { id: 'shop', header: text('Shop', 'Duka'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'category', header: text('Business type', 'Aina ya biashara'), cell: ({ row }) => row.original.business_category },
    { id: 'documents', header: text('Documents', 'Hati'), cell: ({ row }) => row.original.business_licence_document
      ? <span>{text('Licence on file', 'Leseni ipo')}</span> : <span className="muted">{text('No licence yet', 'Bado hakuna leseni')}</span> },
    { id: 'added', header: text('Registered', 'Ilisajiliwa'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'next', header: text('Next step', 'Hatua inayofuata'), cell: ({ row }) => row.original.approval_blockers[0]
      ? blockerLabel(row.original.approval_blockers[0], text) : text('Review and approve', 'Kagua na uidhinishe') },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.name}
      primary={[{ label: text('Review shop', 'Kagua duka'), icon: 'eye', to: `/partners/shops/${encodeURIComponent(row.original.id)}` }]}>
      <DeleteShopButton compact shop={row.original} busy={shops.isFetching} onDeleted={name => {
        setNotice(text(`${name} was deleted permanently. The audit log keeps who deleted it and why.`, `${name} limefutwa kabisa. Kumbukumbu za ukaguzi zinahifadhi aliyelifuta na sababu.`));
        void client.invalidateQueries({ queryKey: ['shops'] });
      }}/>
    </RowActions> },
  ];
  return <div className="partners-onboarding">
    {partners.isPending || registrations.query.isPending || accounts.query.isPending ? <LoadingState previousTimestamp={null}/>
      : partners.isError ? <Failure error={partners.error} retry={() => void partners.refetch()}/>
      : registrations.query.isError ? <Failure error={registrations.query.error} retry={() => void registrations.query.refetch()}/>
      : accounts.query.isError ? <Failure error={accounts.query.error} retry={() => void accounts.query.refetch()}/>
      : <Panel title={text('Partners in onboarding', 'Washirika wanaoandaliwa')}
        info={<><p>{text('Partners not yet live, oldest first: being prepared (contact, address, licence and both languages checked), awaiting independent approval, or approved and ready to publish.', 'Washirika ambao bado hawajaanza, wa zamani kwanza: wanaoandaliwa (mawasiliano, anwani, leseni na lugha zote mbili hukaguliwa), wanaosubiri idhini huru, au walioidhinishwa na tayari kuchapishwa.')}</p>
          <p>{text('Merchants who registered in the app show as Pending review until their TIN and business licence are verified and approved.', 'Wafanyabiashara waliosajiliwa kwenye programu huonekana kama Inasubiri ukaguzi hadi TIN na leseni ya biashara zao zithibitishwe na kuidhinishwa.')}</p>
          <p>{text('Partners who created an account but have not registered a business yet show as Business not registered.', 'Washirika waliofungua akaunti lakini bado hawajasajili biashara huonekana kama Biashara haijasajiliwa.')}</p></>}>
        {(() => {
          const linked = new Set(partners.data.data.flatMap(partner => partner.shop ? [partner.shop.id] : []));
          const pending = registrations.query.data.data.filter(shop => !linked.has(shop.id));
          const total = partners.data.meta.pagination.total + registrations.query.data.meta.pagination.total
            - (registrations.query.data.data.length - pending.length) + accounts.query.data.meta.pagination.total;
          if (total === 0) return <p className="onboarding-empty">{text('No partners are in onboarding right now. New partners appear here while they are prepared, reviewed and approved, until they are published.', 'Hakuna washirika wanaoandaliwa kwa sasa. Washirika wapya huonekana hapa wakiandaliwa, kukaguliwa na kuidhinishwa, hadi watakapochapishwa.')}</p>;
          return <>
            <ListToolbar count={`${total} ${text('partners', 'washirika')}`}/>
            {partners.data.meta.pagination.total > 0 && <>
              <DataTable rows={partners.data.data} columns={partnerColumns} filterable={false} externalPagination pagination={partners.data.meta.pagination} loading={partners.isFetching} previousTimestamp={null}/>
              <Pager page={page} last={partners.data.meta.pagination.last_page} onPage={setPage} labels={pagerLabels(text)}/>
            </>}
            {pending.length > 0 && <MerchantRegistrationsTable rows={pending} loading={registrations.query.isFetching} page={registrations.page}
              last={registrations.query.data.meta.pagination.last_page} onPage={registrations.setPage} perPage={registrations.query.data.meta.pagination.per_page} pager={pagerLabels(text)} text={text}/>}
            {accounts.query.data.meta.pagination.total > 0 && <MerchantAccountsTable rows={accounts.query.data.data} loading={accounts.query.isFetching}
              page={accounts.page} last={accounts.query.data.meta.pagination.last_page} onPage={accounts.setPage} perPage={accounts.query.data.meta.pagination.per_page} pager={pagerLabels(text)} text={text}/>}
          </>;
        })()}
      </Panel>}
    {shops.isPending ? <LoadingState previousTimestamp={null}/> : shops.isError ? <Failure error={shops.error} retry={() => void shops.refetch()}/>
      : <Panel title={text('Merchant shops awaiting review', 'Maduka yanayosubiri ukaguzi')}
        info={<p>{text('Shops merchants registered in the app, waiting for a staff decision.', 'Maduka yaliyosajiliwa na wafanyabiashara kwenye programu, yanayosubiri uamuzi wa mfanyakazi.')}</p>}>
        {notice && <p role="status">{notice}</p>}
        {shops.data.meta.pagination.total === 0
          ? <p className="onboarding-empty">{text('No merchant shops are waiting for review right now.', 'Hakuna maduka ya wafanyabiashara yanayosubiri ukaguzi kwa sasa.')}</p>
          : <>
            <ListToolbar count={`${shops.data.meta.pagination.total} ${text('shops', 'maduka')}`}/>
            <DataTable rows={shops.data.data} columns={shopColumns} filterable={false} externalPagination pagination={shops.data.meta.pagination} loading={shops.isFetching} previousTimestamp={null}/>
            <Pager page={shopPage} last={shops.data.meta.pagination.last_page} onPage={setShopPage} labels={pagerLabels(text)}/>
          </>}
      </Panel>}
  </div>;
}
