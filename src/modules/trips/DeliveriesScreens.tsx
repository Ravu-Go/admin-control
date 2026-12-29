import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { cashFilters, commandDelivery, decideDeliveryCash, deliveryFilters, deliveryKeys, loadDeliveries, loadDelivery, loadDeliveryCash,
  type CashDecision, type Delivery, type DeliveryAction, type DeliveryCash, type DeliveryDetail } from '../../api/deliveries';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, Hint, KpiCard, Panel, StatusBadge, type ConfirmedCommand } from '../../design/components';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { DataTable } from '../../design/DataTable';
import { Icon } from '../../design/Icon';
import { PageHeader } from '../../design/PageHeader';
import { RowActions, type RowAction } from '../../design/RowActions';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { Select } from '../../design/Select';
import { LoadingState } from '../../design/States';
import { Pager } from '../administration/ListToolbar';
import { date, money, useCopy, useExpiry } from '../payments/PaymentsScreen';
import { TripSections } from './TripSections';
import { actionCopy, cashDirection, cashStatus, deliveryStatus, eventLabel, returnReason, vehicleLabel } from './deliveryLabels';
import './Trips.css';

const REFRESH = 15_000;

function Unavailable({ retry }: { retry: () => void }) {
  const { text } = useCopy();
  return <Panel title={text('Deliveries unavailable', 'Oda hazipatikani')}><p role="alert">{text('Current records could not be loaded. Check your access and connection, then reload.', 'Rekodi za sasa hazijapakiwa. Hakiki ruhusa na muunganisho, kisha pakia tena.')}</p><Button kind="secondary" onClick={retry}>{text('Reload', 'Pakia tena')}</Button></Panel>;
}
function Freshness({ fetching }: { fetching: boolean }) {
  const { text } = useCopy();
  return <p className="trip-freshness" role="status">{fetching ? text('Refreshing current records…', 'Inapakia rekodi za sasa…') : text('Refreshes every 15 seconds', 'Hupakia kila sekunde 15')}</p>;
}
function DeliveryState({ status }: { status: Delivery['status'] }) {
  const { text } = useCopy(); const { label, tone } = deliveryStatus(status, text);
  return <StatusBadge status={tone} label={label}/>;
}
function CashState({ debt }: { debt: DeliveryCash }) {
  const { text } = useCopy(); const { label, tone } = cashStatus(debt, text);
  return <StatusBadge status={tone} label={label}/>;
}
const place = (shop: Delivery['shop']) => shop.branch ? `${shop.name} · ${shop.branch}` : shop.name;

/** Filter, area and page live in the URL, so reloads and shared links keep them. */
function useListParams<T extends string>(filters: readonly T[], fallback: T) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('filter');
  return {
    filter: (filters as readonly string[]).includes(raw ?? '') ? raw as T : fallback,
    page: /^[1-9]\d{0,5}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1,
    area: params.get('area_code') ?? '',
    change: (key: string, value: string) => setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); if (key !== 'page') next.delete('page'); return next; }),
  };
}
function Toolbar({ options, filter, label, area, areas, change }: { options: { id: string; label: string }[]; filter: string; label: string; area: string; areas: string[]; change: (key: string, value: string) => void }) {
  const { text } = useCopy();
  return <div className="trips-toolbar"><SegmentedFilter options={options} value={filter} onChange={value => change('filter', value)} label={label}/>
    <label>{text('Area', 'Eneo')}<Select density="compact" aria-label={text('Area', 'Eneo')} value={area} onChange={event => change('area_code', event.target.value)}><option value="">{text('All permitted areas', 'Maeneo yote yenye ruhusa')}</option>{area && !areas.includes(area) && <option value={area}>{area}</option>}{areas.map(value => <option key={value}>{value}</option>)}</Select></label></div>;
}
function Pages({ page, last, change }: { page: number; last: number; change: (key: string, value: string) => void }) {
  const { text } = useCopy();
  return <Pager page={page} last={last} onPage={value => change('page', String(value))} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>;
}

/** Partner orders on the road now, and the ones that ended. */
export function DeliveriesQueue() {
  const { text, locale } = useCopy(); const location = useLocation();
  const { filter, page, area, change } = useListParams(deliveryFilters, 'live');
  const result = useQuery({ queryKey: deliveryKeys.list(filter, page, area), queryFn: ({ signal }) => loadDeliveries(filter, page, area, signal), refetchInterval: REFRESH, retry: false, placeholderData: keepPreviousData }); useExpiry(result.error);
  const data = result.isError ? undefined : result.data;
  const attention = data?.meta.cash_attention_count ?? 0;
  const columns: ColumnDef<Delivery>[] = [
    { header: text('Order', 'Oda'), id: 'reference', cell: ({ row }) => <><strong>{row.original.reference}</strong><small className="trip-subline">{row.original.area_code} · {vehicleLabel(row.original.vehicle_type, text)}</small></> },
    { header: text('Shop / client', 'Duka / mteja'), id: 'shop', cell: ({ row }) => <>{place(row.original.shop)}<small className="trip-subline">{row.original.client.display_name}</small></> },
    { header: text('Driver', 'Dereva'), id: 'driver', cell: ({ row }) => row.original.driver?.display_name ?? text('None', 'Hakuna') },
    { header: text('Stage', 'Hatua'), id: 'status', cell: ({ row }) => <><DeliveryState status={row.original.status}/><small className="trip-subline">{text('since', 'tangu')} {date(row.original.closed_at ?? row.original.arrived_at_client_at ?? row.original.picked_up_at ?? row.original.accepted_at ?? row.original.searching_since, locale)}</small></> },
    { header: text('Client pays', 'Mteja analipa'), id: 'amount', cell: ({ row }) => <>{money(row.original.goods_amount + row.original.fee_amount, locale, '')}<small className="trip-subline">{text('fee', 'ada')} {money(row.original.fee_amount, locale, '')}</small></> },
    { header: text('Actions', 'Hatua'), id: 'action', cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.reference} primary={[{ label: text('Open delivery', 'Fungua oda'), icon: 'eye', to: `/trips/deliveries/${row.original.id}`, state: { returnTo: location.pathname + location.search } }]}/> },
  ];
  return <><TripSections current="deliveries"/><div className="trips-screen">
    <PageHeader title={text('Partner deliveries', 'Oda za washirika')} subtitle={text('Orders from shops and restaurants carried by RAVU drivers · Only the client’s code ends a delivery', 'Oda za maduka na migahawa zinazobebwa na madereva wa RAVU · Msimbo wa mteja pekee humaliza oda')}/>
    <Toolbar options={[{ id: 'live', label: text('Live', 'Za sasa') }, { id: 'closed', label: text('Ended', 'Zilizoisha') }]} filter={filter} label={text('Delivery views', 'Mionekano ya oda')} area={area} areas={data?.meta.areas ?? []} change={change}/>
    <div className="trips-kpis">
      <KpiCard icon="trips" label={text('In progress', 'Zinaendelea')} value={data ? String(data.meta.active_count) : null} context={text('Now', 'Sasa')} detail={text('From driver search to handover', 'Kutafuta dereva hadi kukabidhi')}/>
      <KpiCard icon="search" tone={data?.meta.searching_count ? 'amber' : undefined} label={text('Without a driver', 'Bila dereva')} value={data ? String(data.meta.searching_count) : null} context={text('Now', 'Sasa')} detail={text('Still being offered to drivers', 'Bado zinatolewa kwa madereva')}/>
      <KpiCard icon="wallet" tone={attention ? 'red' : undefined} label={text('Cash to check', 'Fedha za kukagua')} value={data ? String(attention) : null} context={text('Disputed or overdue', 'Zinazopingwa au zilizochelewa')} detail={text('See Driver cash', 'Tazama Fedha za madereva')}/>
    </div>
    <Freshness fetching={result.isFetching}/>
    {result.isPending ? <LoadingState previousTimestamp={null}/> : result.isError ? <Unavailable retry={() => void result.refetch()}/>
      : <Panel title={filter === 'live' ? text('Live deliveries', 'Oda za sasa') : text('Ended deliveries', 'Oda zilizoisha')} className="trips-queue">
        <DataTable rows={result.data.data} columns={columns.map(column => ({ ...column, enableSorting: false }))} externalPagination pagination={result.data.meta.pagination} filterable={false} previousTimestamp={null} scrollLabel={text('Deliveries table', 'Jedwali la oda')}
          emptyMessage={filter === 'live' ? text('No partner order is on the road right now.', 'Hakuna oda ya mshirika inayoendelea sasa.') : text('No delivery has ended yet.', 'Hakuna oda iliyoisha bado.')}/>
        <Pages page={page} last={result.data.meta.pagination.last_page} change={change}/>
      </Panel>}
  </div></>;
}

/** Asks for a reason, sends the decision once, and reloads every delivery view. */
function useDeliveryCommand() {
  const client = useQueryClient(); const { clear } = useStaffSession();
  return async (send: () => Promise<unknown>) => {
    try { await send(); void client.invalidateQueries({ queryKey: deliveryKeys.all }); }
    catch (error) {
      if (error instanceof StaffAuthError && [401, 419].includes(error.status)) clear();
      if (error instanceof StaffAuthError && error.status === 409) void client.invalidateQueries({ queryKey: deliveryKeys.all });
      throw error;
    }
  };
}
function CashDecisionDialog({ debt, decision, allowed, onClose }: { debt: DeliveryCash; decision: CashDecision; allowed: boolean; onClose: () => void }) {
  const { text, locale } = useCopy(); const send = useDeliveryCommand();
  const amount = money(debt.amount, locale, '');
  const goods = debt.kind === 'goods';
  const effect = decision === 'paid'
    ? goods ? text(`Records that ${debt.driver.display_name} gave ${debt.shop.name} ${amount} and marks the order’s goods as paid. RAVU sends no money.`, `Hurekodi kuwa ${debt.driver.display_name} ameipa ${debt.shop.name} ${amount} na mzigo wa oda umelipwa. RAVU haitumi fedha.`)
      : text(`Records that ${debt.shop.name} gave ${debt.driver.display_name} ${amount}. RAVU sends no money.`, `Hurekodi kuwa ${debt.shop.name} limempa ${debt.driver.display_name} ${amount}. RAVU haitumi fedha.`)
    : goods ? text(`${debt.driver.display_name} still owes ${amount} and gets new time to pay. Both sides are told.`, `${debt.driver.display_name} bado anadaiwa ${amount} na anapewa muda mpya wa kulipa. Pande zote zitajulishwa.`)
      : text(`${debt.shop.name} still owes ${amount} and gets new time to pay. Both sides are told.`, `${debt.shop.name} bado linadaiwa ${amount} na linapewa muda mpya wa kulipa. Pande zote zitajulishwa.`);
  return <ConfirmDialog title={decision === 'paid' ? text('Record as paid', 'Rekodi imelipwa') : text('Record as not paid', 'Rekodi haijalipwa')} description={effect} version={debt.version} currentVersion={debt.version} canConfirm={allowed} onCancel={onClose}
    onConfirm={async command => { await send(() => decideDeliveryCash(debt.id, decision, { version: command.version, reason: command.reason }, command.idempotencyKey)); onClose(); }}/>;
}
/** "Not paid" only answers a claim, so it needs one side to have reported or disputed the payment. */
function decisionsFor(debt: DeliveryCash): CashDecision[] { return debt.status === 'settled' ? [] : debt.status === 'open' ? ['paid'] : ['paid', 'not_paid']; }

export function DeliveryCashQueue() {
  const { text, locale } = useCopy(); const { session } = useStaffSession(); const location = useLocation();
  const { filter, page, area, change } = useListParams(cashFilters, 'attention');
  const [deciding, setDeciding] = useState<{ id: string; decision: CashDecision } | null>(null);
  const result = useQuery({ queryKey: deliveryKeys.cash(filter, page, area), queryFn: ({ signal }) => loadDeliveryCash(filter, page, area, signal), refetchInterval: REFRESH, retry: false, placeholderData: keepPreviousData }); useExpiry(result.error);
  const canDecide = !!session?.permissions.includes('disputes.manage');
  const data = result.isError ? undefined : result.data;
  const selected = data?.data.find(debt => debt.id === deciding?.id);
  const decide = (debt: DeliveryCash): RowAction[] => canDecide ? decisionsFor(debt).map(decision => ({ icon: decision === 'paid' ? 'check' : 'alert', label: decision === 'paid' ? text('Record as paid…', 'Rekodi imelipwa…') : text('Record as not paid…', 'Rekodi haijalipwa…'), onClick: () => setDeciding({ id: debt.id, decision }) })) : [];
  const columns: ColumnDef<DeliveryCash>[] = [
    { header: text('Order', 'Oda'), id: 'reference', cell: ({ row }) => <><strong>{row.original.reference}</strong><small className="trip-subline">{row.original.area_code}</small></> },
    { header: text('Who owes', 'Nani anadaiwa'), id: 'kind', cell: ({ row }) => <>{cashDirection(row.original, text)}<small className="trip-subline">{row.original.kind === 'goods' ? text('Money for the goods', 'Fedha za mzigo') : text('Fee for a failed delivery', 'Ada ya oda iliyoshindikana')}</small></> },
    { header: text('Driver / shop', 'Dereva / duka'), id: 'people', cell: ({ row }) => <>{row.original.driver.display_name}<small className="trip-subline">{place(row.original.shop)}</small></> },
    { header: text('Amount', 'Kiasi'), id: 'amount', cell: ({ row }) => money(row.original.amount, locale, '') },
    { header: text('State', 'Hali'), id: 'status', cell: ({ row }) => <><CashState debt={row.original}/><small className="trip-subline">{row.original.settled_at ? date(row.original.settled_at, locale) : `${text('due', 'mwisho')} ${date(row.original.due_at, locale)}`}</small></> },
    { header: text('Actions', 'Hatua'), id: 'action', cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.reference} primary={[{ label: text('Open delivery', 'Fungua oda'), icon: 'eye', to: `/trips/deliveries/${row.original.delivery_id}`, state: { returnTo: location.pathname + location.search } }]} more={decide(row.original)}/> },
  ];
  return <><TripSections current="cash"/><div className="trips-screen">
    <PageHeader title={text('Driver cash', 'Fedha za madereva')} subtitle={text('Cash drivers and shops owe each other after partner deliveries · RAVU records it and never holds it', 'Fedha ambazo madereva na maduka wanadaiana baada ya oda · RAVU hurekodi tu, haishiki fedha')}/>
    <Toolbar options={[{ id: 'attention', label: text('Needs a decision', 'Zinahitaji uamuzi') }, { id: 'open', label: text('Not settled', 'Hazijalipwa') }, { id: 'settled', label: text('Settled', 'Zimelipwa') }]} filter={filter} label={text('Cash views', 'Mionekano ya fedha')} area={area} areas={data?.meta.areas ?? []} change={change}/>
    <div className="trips-kpis">
      <KpiCard icon="alert" tone={data?.meta.disputed_count ? 'red' : undefined} label={text('Disputed', 'Zinazopingwa')} value={data ? String(data.meta.disputed_count) : null} context={text('Now', 'Sasa')} detail={text('One side says the money did not arrive', 'Upande mmoja unasema fedha hazikufika')}/>
      <KpiCard icon="clock" tone={data?.meta.overdue_count ? 'amber' : undefined} label={text('Overdue', 'Zilizochelewa')} value={data ? String(data.meta.overdue_count) : null} context={text('Now', 'Sasa')} detail={text('Drivers who are late get no new deliveries', 'Madereva waliochelewa hawapati oda mpya')}/>
      <KpiCard icon="wallet" label={text('Owed to shops', 'Maduka yanadai')} value={data ? money(data.meta.owed_to_shops_amount, locale, '') : null} context={text('Not settled yet', 'Hazijalipwa bado')} detail={text('Goods money held by drivers', 'Fedha za mizigo zilizo kwa madereva')}/>
    </div>
    <Freshness fetching={result.isFetching}/>
    {result.isPending ? <LoadingState previousTimestamp={null}/> : result.isError ? <Unavailable retry={() => void result.refetch()}/>
      : <Panel title={text('Payments between drivers and shops', 'Malipo kati ya madereva na maduka')} className="trips-queue">
        <DataTable rows={result.data.data} columns={columns.map(column => ({ ...column, enableSorting: false }))} externalPagination pagination={result.data.meta.pagination} filterable={false} previousTimestamp={null} scrollLabel={text('Driver cash table', 'Jedwali la fedha za madereva')}
          emptyMessage={filter === 'attention' ? text('No payment needs a decision.', 'Hakuna malipo yanayohitaji uamuzi.') : filter === 'open' ? text('Everything is settled.', 'Malipo yote yamekamilika.') : text('No payment has been settled yet.', 'Hakuna malipo yaliyokamilika bado.')}/>
        <Pages page={page} last={result.data.meta.pagination.last_page} change={change}/>
        {!canDecide && <Hint>{text('View only. Deciding a payment needs the disputes.manage permission.', 'Kusoma tu. Kuamua malipo kunahitaji ruhusa ya disputes.manage.')}</Hint>}
      </Panel>}
    {deciding && selected && <CashDecisionDialog debt={selected} decision={deciding.decision} allowed={canDecide && decisionsFor(selected).includes(deciding.decision)} onClose={() => setDeciding(null)}/>}
  </div></>;
}

export function DeliveryReview() {
  const { deliveryId = '' } = useParams();
  const result = useQuery({ queryKey: deliveryKeys.detail(deliveryId), queryFn: ({ signal }) => loadDelivery(deliveryId, signal), refetchInterval: REFRESH, retry: false }); useExpiry(result.error);
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Unavailable retry={() => void result.refetch()}/>;
  return <DeliveryRecord key={deliveryId} record={result.data} fetching={result.isFetching}/>;
}
function Fact({ label, children }: { label: string; children: ReactNode }) { return <><dt>{label}</dt><dd>{children}</dd></>; }

function DeliveryRecord({ record, fetching }: { record: DeliveryDetail; fetching: boolean }) {
  const { text, locale } = useCopy(); const { session } = useStaffSession(); const location = useLocation(); const send = useDeliveryCommand();
  const [action, setAction] = useState<DeliveryAction | null>(null);
  const [deciding, setDeciding] = useState<{ id: string; decision: CashDecision } | null>(null);
  const permitted = (permission: 'dispatch.manage' | 'disputes.manage' | 'accounts.read' | 'marketplace.read') => !!session?.permissions.includes(permission);
  const can = (value: DeliveryAction) => record.actions.includes(value) && permitted(value === 'loss' ? 'disputes.manage' : 'dispatch.manage');
  const candidate = (location.state as { returnTo?: unknown } | null)?.returnTo;
  const returnTo = typeof candidate === 'string' && /^\/trips\/(deliveries|cash)(?:\?[^#]*)?$/.test(candidate) ? candidate : '/trips/deliveries';
  const amount = (value: number) => money(value, locale, '');
  const code = record.client_code;
  const debt = record.cash.find(value => value.id === deciding?.id);
  const person = (value: { id: string; display_name: string }) => permitted('accounts.read') ? <Link to={`/accounts/${value.id}`}>{value.display_name}</Link> : value.display_name;
  const confirm = async (value: DeliveryAction, command: ConfirmedCommand) => { await send(() => commandDelivery(record.id, value, { version: command.version, reason: command.reason }, command.idempotencyKey)); setAction(null); };
  return <><TripSections current={returnTo.startsWith('/trips/cash') ? 'cash' : 'deliveries'}/><div className="trips-screen">
    <PageHeader title={`${text('Delivery', 'Oda')} ${record.reference}`} subtitle={`${place(record.shop)} · ${text('Driver', 'Dereva')} ${record.driver?.display_name ?? text('none yet', 'bado')}`}
      above={<Breadcrumbs items={[{ label: returnTo.startsWith('/trips/cash') ? text('Driver cash', 'Fedha za madereva') : text('Partner deliveries', 'Oda za washirika'), to: returnTo }, { label: record.reference }]}/>}/>
    <Freshness fetching={fetching}/>
    <div className="trips-review-grid delivery-grid">
      <Panel title={text('Order and money', 'Oda na fedha')}>
        <DeliveryState status={record.status}/>{record.return_reason && <p>{returnReason(record.return_reason, text)}.</p>}
        <dl className="trip-facts">
          <Fact label={text('Shop', 'Duka')}>{permitted('marketplace.read') ? <Link to={`/partners/shops/${record.shop.id}`}>{place(record.shop)}</Link> : place(record.shop)}</Fact>
          <Fact label={text('Client', 'Mteja')}>{person(record.client)}</Fact>
          <Fact label={text('Driver', 'Dereva')}>{record.driver ? person(record.driver) : '—'}</Fact>
          <Fact label={text('Vehicle and area', 'Chombo na eneo')}>{vehicleLabel(record.vehicle_type, text)} · {record.area_code}</Fact>
          <Fact label={text('Items', 'Bidhaa')}><ul className="delivery-items">{record.items.map((item, index) => <li key={index}>{item.quantity} × {item.name}</li>)}</ul></Fact>
          <Fact label={text('Goods to collect', 'Fedha za mzigo')}>{record.goods_amount ? amount(record.goods_amount) : text('Already paid', 'Imeshalipwa')}</Fact>
          <Fact label={text('Delivery fee', 'Ada ya usafirishaji')}>{amount(record.fee_amount)} · {text('kept by the driver', 'inabaki kwa dereva')}</Fact>
          <Fact label={text('Client pays in cash', 'Mteja analipa taslimu')}><strong>{amount(record.goods_amount + record.fee_amount)}</strong></Fact>
          <Fact label={text('Estimated route', 'Njia iliyokadiriwa')}>{(record.distance_meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km · {Math.round(record.duration_seconds / 60)} {text('min', 'dak')}</Fact>
        </dl>
      </Panel>
      <div className="delivery-side">
        <Panel title={text('Proof of delivery', 'Uthibitisho wa kufikishwa')} info={text('The client receives the code when the driver collects the goods. Staff can never see it or end a delivery without it.', 'Mteja hupokea msimbo dereva anapochukua mzigo. Watumishi hawawezi kuuona wala kumaliza oda bila huo.')}>
          <StatusBadge status={code.confirmed ? 'success' : 'neutral'} label={code.confirmed ? text('Client’s code confirmed', 'Msimbo wa mteja umethibitishwa') : text('Not confirmed', 'Haujathibitishwa')}/>
          <dl className="trip-facts"><Fact label={text('Times code was sent', 'Mara msimbo ulivyotumwa')}>{code.sent}</Fact><Fact label={text('Wrong tries', 'Majaribio yasiyo sahihi')}>{code.wrong_attempts}</Fact></dl>
        </Panel>
        <Panel title={text('Staff steps', 'Hatua za watumishi')}>
          {record.actions.length ? <div className="trip-controls">{record.actions.map(value => <Button key={value} kind="secondary" disabled={!can(value)} onClick={() => setAction(value)}>{actionCopy(value, text).label}…</Button>)}</div>
            : <p>{text('This delivery has ended, so nothing can be changed here.', 'Oda hii imeisha, kwa hiyo hakuna kinachoweza kubadilishwa hapa.')}</p>}
          {record.actions.some(value => !can(value)) && <Hint>{text('Greyed steps need a permission you do not have.', 'Hatua zilizofifishwa zinahitaji ruhusa usiyo nayo.')}</Hint>}
        </Panel>
      </div>
      <Panel title={text('History', 'Historia')}>
        <ol className="trip-events">{record.events.map(event => <li key={event.id}><Icon name={event.event.endsWith('_refused') || event.event === 'cash_disputed' || event.event === 'goods_lost' ? 'alert' : 'check'}/><div><strong>{eventLabel(event.event, text)}</strong>
          <time dateTime={event.created_at}>{date(event.created_at, locale)}{event.driver_distance_meters !== null && ` · ${text('driver was', 'dereva alikuwa')} ${event.driver_distance_meters.toLocaleString(locale)} m ${text('away', 'mbali')}`}</time></div></li>)}</ol>
        {!record.events.length && <p>{text('Nothing has been recorded yet.', 'Hakuna kilichorekodiwa bado.')}</p>}
      </Panel>
      <Panel title={text('Cash to settle', 'Fedha za kulipana')}>
        {record.cash.map(value => <article className="trip-dispute" key={value.id}><h3>{cashDirection(value, text)} {amount(value.amount)}</h3><CashState debt={value}/>
          <p>{value.settled_at ? `${text('Settled', 'Limelipwa')} ${date(value.settled_at, locale)}` : `${text('Due', 'Mwisho')} ${date(value.due_at, locale)}`}</p>
          {permitted('disputes.manage') && decisionsFor(value).length > 0 && <div className="trip-private-actions">{decisionsFor(value).map(decision => <Button key={decision} kind="secondary" onClick={() => setDeciding({ id: value.id, decision })}>{decision === 'paid' ? text('Record as paid…', 'Rekodi imelipwa…') : text('Record as not paid…', 'Rekodi haijalipwa…')}</Button>)}</div>}
        </article>)}
        {!record.cash.length && <p>{text('Nobody owes anything for this delivery.', 'Hakuna anayedaiwa kwa oda hii.')}</p>}
      </Panel>
    </div>
    {action && <ConfirmDialog title={actionCopy(action, text).label} description={actionCopy(action, text).effect} version={record.version} currentVersion={record.version} canConfirm={can(action)} confirmKind={actionCopy(action, text).danger ? 'danger' : 'primary'} onCancel={() => setAction(null)} onConfirm={command => confirm(action, command)}/>}
    {deciding && debt && <CashDecisionDialog debt={debt} decision={deciding.decision} allowed={permitted('disputes.manage') && decisionsFor(debt).includes(deciding.decision)} onClose={() => setDeciding(null)}/>}
  </div></>;
}
