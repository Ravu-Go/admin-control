import { ActionToast } from '../../design/ActionToast';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { addFleetVehicle, createFleet, fleetKeys, loadFleet, loadFleets, recordFleetPayment, updateFleet, updateFleetVehicle,
  type Fleet, type FleetDetail, type FleetFields, type FleetVehicle, type FleetVehicleType } from '../../api/fleets';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, ConfirmDialog, Panel, StatusBadge, type ConfirmedCommand, Hint } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { ListToolbar, Pager } from '../administration/ListToolbar';
import { FLEET_TIER_NAMES } from './FleetPricing';
import { MembershipFailure, membershipDate, membershipMoney, useMembershipCopy, useMembershipExpiry } from './MembershipsScreen';
import { VEHICLES, VehicleIcon } from './vehicles';
import { Select } from '../../design/Select';
import { RowActions } from '../../design/RowActions';

type Text = (en: string, sw: string) => string;
const FLEET_TYPES: { id: FleetVehicleType; name: [string, string] }[] = [...VEHICLES.map(item => ({ id: item.id as FleetVehicleType, name: item.name })),
  { id: 'bus', name: ['Bus', 'Basi'] }, { id: 'truck', name: ['Truck', 'Lori'] }];
const typeName = (type: FleetVehicleType, text: Text) => text(...(FLEET_TYPES.find(item => item.id === type)?.name ?? ['Vehicle', 'Chombo']));
const statusLabel = (status: Fleet['status'], text: Text) => ({ active: text('Active', 'Hai'), suspended: text('Suspended', 'Imesimamishwa'), closed: text('Closed', 'Imefungwa') })[status];
const statusTone = (status: Fleet['status']) => status === 'active' ? 'success' as const : status === 'suspended' ? 'pending' as const : 'danger' as const;

function useSettled(value: string, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value.trim()), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

/** Fleet (business) memberships: search, status filter and each fleet's tier, size, annual total and paid-through date. */
export function FleetDirectory() {
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession();
  const [query, setQuery] = useState(''); const [status, setStatus] = useState('');
  const q = useSettled(query); const key = `${q}|${status}`;
  const [paging, setPaging] = useState({ key, page: 1 }); const page = paging.key === key ? paging.page : 1;
  const result = useQuery({ queryKey: fleetKeys.list(page, q, status), queryFn: ({ signal }) => loadFleets({ page, q, status }, signal), placeholderData: keepPreviousData, retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(result.error);
  const columns: ColumnDef<Fleet>[] = [
    { id: 'fleet', header: text('Fleet', 'Kampuni'), cell: ({ row }) => <span className="fleet-name"><Link to={`/memberships/fleets/${row.original.id}`}>{row.original.name}</Link><small>{row.original.owner_name}</small></span> },
    { id: 'tier', header: text('Tier', 'Daraja'), cell: ({ row }) => row.original.tier ? FLEET_TIER_NAMES[row.original.tier] : <span className="muted">{text('Below 2 vehicles', 'Chini ya vyombo 2')}</span> },
    { id: 'vehicles', header: text('Active vehicles', 'Vyombo hai'), cell: ({ row }) => row.original.active_vehicles },
    { id: 'total', header: text('Annual total', 'Jumla kwa mwaka'), cell: ({ row }) => row.original.annual_total_minor === null ? <span className="muted">{row.original.tier === 'ENTERPRISE' ? text('Negotiate fees', 'Kubaliana ada') : '—'}</span> : membershipMoney(row.original.annual_total_minor, locale) },
    { id: 'paid', header: text('Paid through', 'Imelipiwa hadi'), cell: ({ row }) => row.original.paid_through ? membershipDate(row.original.paid_through, locale) : <span className="muted">{text('Not paid', 'Haijalipwa')}</span> },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <StatusBadge status={statusTone(row.original.status)} label={statusLabel(row.original.status, text)}/> },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <MembershipFailure retry={() => void result.refetch()}/>;
  const { total, last_page } = result.data.meta.pagination;
  return <Panel title={text('Fleet memberships', 'Uanachama wa makampuni')} className="membership-queue fleet-directory"
    info={<p>{text('A fleet pays an annual account fee plus a membership for each active vehicle. Drivers of covered vehicles are members through the fleet.', 'Kampuni hulipa ada ya mwaka ya akaunti pamoja na uanachama kwa kila chombo kinachotumika. Madereva wa vyombo vilivyolipiwa ni wanachama kupitia kampuni.')}</p>}>
    <ListToolbar count={total === 1 ? text('1 fleet', 'Kampuni 1') : text(`${total} fleets`, `Kampuni ${total}`)}
      search={{ label: text('Search fleets', 'Tafuta makampuni'), value: query, onChange: setQuery, placeholder: text('Fleet or owner name', 'Jina la kampuni au mmiliki'), clearLabel: text('Clear search', 'Futa utafutaji') }}
      filter={{ label: text('Status', 'Hali'), value: status, onChange: setStatus, options: [{ id: '', label: text('All', 'Zote') }, { id: 'active', label: text('Active', 'Hai') }, { id: 'suspended', label: text('Suspended', 'Imesimamishwa') }, { id: 'closed', label: text('Closed', 'Imefungwa') }] }}
      action={session?.permissions.includes('memberships.manage') ? <Link className="button primary" to="/memberships/fleets/new">{text('New fleet', 'Kampuni mpya')}</Link> : undefined}/>
    <DataTable rows={result.data.data} columns={columns} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null}
      emptyMessage={q || status ? text('No fleet matches these filters.', 'Hakuna kampuni inayolingana na vichujio hivi.') : text('No fleet accounts yet.', 'Bado hakuna akaunti za makampuni.')}/>
    <Pager page={page} last={last_page} onPage={next => setPaging({ key, page: next })} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>
  </Panel>;
}

const toMinor = (value: string) => value.trim() === '' ? null : Number(value.replace(/[,\s]/g, '')) * 100;
const validWhole = (value: string) => value.trim() === '' || /^\d{1,9}$/.test(value.replace(/[,\s]/g, ''));

/** Fleet owner and account details; Enterprise fleets also carry their negotiated fees. */
function FleetForm({ fleet, busy, onSubmit, onCancel }: { fleet: FleetDetail | null; busy: boolean; onSubmit: (fields: FleetFields & { status: Fleet['status'] }) => void; onCancel?: (() => void) | undefined }) {
  const { text } = useMembershipCopy();
  const [values, setValues] = useState({ name: fleet?.name ?? '', owner_name: fleet?.owner_name ?? '', owner_phone: '', owner_account_id: fleet?.owner_account_id ?? '', area_code: fleet?.area_code ?? '',
    status: fleet?.status ?? 'active' as Fleet['status'], account_fee: fleet?.negotiated_account_fee_minor ? String(fleet.negotiated_account_fee_minor / 100) : '', vehicle_fee: fleet?.negotiated_vehicle_fee_minor ? String(fleet.negotiated_vehicle_fee_minor / 100) : '' });
  const [error, setError] = useState(false);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues(current => ({ ...current, [key]: event.target.value }));
  const enterprise = fleet?.quote.tier === 'ENTERPRISE' || !!fleet?.negotiated_account_fee_minor;
  return <form className="fleet-form" noValidate onSubmit={event => {
    event.preventDefault();
    const phone = values.owner_phone.trim(); const account = values.owner_account_id.trim();
    const bad = values.name.trim().length < 2 || values.owner_name.trim().length < 2 || (phone !== '' && !/^\+255[67]\d{8}$/.test(phone)) || (account !== '' && !/^\d{1,18}$/.test(account)) || !validWhole(values.account_fee) || !validWhole(values.vehicle_fee);
    setError(bad); if (bad) return;
    onSubmit({ name: values.name.trim(), owner_name: values.owner_name.trim(), ...(phone ? { owner_phone: phone } : fleet ? {} : { owner_phone: null }), owner_account_id: account ? Number(account) : null,
      area_code: values.area_code.trim() || null, negotiated_account_fee_minor: toMinor(values.account_fee), negotiated_vehicle_fee_minor: toMinor(values.vehicle_fee), status: values.status });
  }}>
    <fieldset className="fleet-form-section"><legend>{text('Fleet', 'Kampuni')}</legend>
      <label>{text('Fleet or company name', 'Jina la kampuni')}<input value={values.name} onChange={set('name')} maxLength={120}/></label>
      <label>{text('Operating area code · optional', 'Msimbo wa eneo · hiari')}<input value={values.area_code} onChange={set('area_code')} maxLength={50}/></label>
      {fleet && <label>{text('Status', 'Hali')}<Select value={values.status} onChange={set('status')}><option value="active">{text('Active', 'Hai')}</option><option value="suspended">{text('Suspended', 'Imesimamishwa')}</option><option value="closed">{text('Closed', 'Imefungwa')}</option></Select></label>}
    </fieldset>
    <fieldset className="fleet-form-section"><legend>{text('Owner', 'Mmiliki')}</legend>
      <label>{text('Owner name', 'Jina la mmiliki')}<input value={values.owner_name} onChange={set('owner_name')} maxLength={120}/></label>
      <label>{fleet ? text(`Owner phone · ${fleet.owner_phone_masked ?? 'none'} · leave blank to keep`, `Simu ya mmiliki · ${fleet.owner_phone_masked ?? 'hakuna'} · acha wazi kubakiza`) : text('Owner phone · optional', 'Simu ya mmiliki · hiari')}<input value={values.owner_phone} onChange={set('owner_phone')} placeholder="+2557XXXXXXXX" inputMode="tel"/></label>
      <label>{text('Owner RAVU account ID · optional', 'Namba ya akaunti ya RAVU ya mmiliki · hiari')}<input value={values.owner_account_id} onChange={set('owner_account_id')} inputMode="numeric"/></label>
    </fieldset>
    {fleet && enterprise
      ? <fieldset className="fleet-form-section"><legend>{text('Enterprise terms (51+ vehicles)', 'Masharti ya Enterprise (vyombo 51+)')}</legend>
        <label>{text('Negotiated account fee (TZS/year) · Enterprise only', 'Ada ya akaunti iliyokubaliwa (TZS/mwaka) · Enterprise pekee')}<input value={values.account_fee} onChange={set('account_fee')} inputMode="numeric"/></label>
        <label>{text('Negotiated fee per vehicle (TZS/year) · Enterprise only', 'Ada iliyokubaliwa kwa chombo (TZS/mwaka) · Enterprise pekee')}<input value={values.vehicle_fee} onChange={set('vehicle_fee')} inputMode="numeric"/></label>
      </fieldset>
      : !fleet && <details className="fleet-form-optional"><summary>{text('Enterprise terms (51+ vehicles) · optional', 'Masharti ya Enterprise (vyombo 51+) · hiari')}</summary>
        <Hint>{text('Only for fleets of 51 or more vehicles, whose fees are negotiated. You can add them later under Fleet details.', 'Kwa makampuni ya vyombo 51 au zaidi pekee, ambayo ada zake hukubaliwa. Unaweza kuziongeza baadaye kwenye Taarifa za kampuni.')}</Hint>
        <div className="fleet-form-section">
        <label>{text('Negotiated account fee (TZS/year) · Enterprise only', 'Ada ya akaunti iliyokubaliwa (TZS/mwaka) · Enterprise pekee')}<input value={values.account_fee} onChange={set('account_fee')} inputMode="numeric"/></label>
        <label>{text('Negotiated fee per vehicle (TZS/year) · Enterprise only', 'Ada iliyokubaliwa kwa chombo (TZS/mwaka) · Enterprise pekee')}<input value={values.vehicle_fee} onChange={set('vehicle_fee')} inputMode="numeric"/></label>
        </div></details>}
    {fleet && values.status !== 'active' && <Hint>{text('A suspended or closed fleet’s drivers stop being members through the fleet.', 'Madereva wa kampuni iliyosimamishwa au kufungwa hawataendelea kuwa wanachama kupitia kampuni.')}</Hint>}
    {error && <p role="alert">{text('Check the names (2+ characters), the phone (+2557… or +2556…), the account ID and whole-shilling fees.', 'Hakiki majina (herufi 2+), simu (+2557… au +2556…), namba ya akaunti na ada kwa shilingi kamili.')}</p>}
    <div className="membership-editor-actions"><Button type="submit" disabled={busy}>{fleet ? text('Review changes', 'Kagua mabadiliko') : text('Review new fleet', 'Kagua kampuni mpya')}</Button>{onCancel && <Button kind="secondary" type="button" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>}</div>
  </form>;
}

type Pending = { title: string; version: number; currentVersion: number; critical?: boolean; run: (command: ConfirmedCommand) => Promise<FleetDetail>; done: string };

/** One fleet: annual total and payment, vehicles with their RAVU IDs and drivers, tier benefits, paid periods and details. */
export function FleetScreen() {
  const { fleetId = '' } = useParams(); const creating = fleetId === 'new';
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession(); const cache = useQueryClient(); const navigate = useNavigate();
  const canManage = !!session?.permissions.includes('memberships.manage'); const canRecord = !!session?.permissions.includes('payments.reconcile');
  const result = useQuery({ queryKey: fleetKeys.detail(fleetId), queryFn: ({ signal }) => loadFleet(fleetId, signal), enabled: !creating, retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(result.error);
  const [pending, setPending] = useState<Pending | null>(null); const [critical, setCritical] = useState<{ pending: Pending; command: ConfirmedCommand } | null>(null);
  const [notice, setNotice] = useState(''); const [editing, setEditing] = useState(false); const [adding, setAdding] = useState(false); const [paying, setPaying] = useState(false);
  const [newFields, setNewFields] = useState<(FleetFields & { status: Fleet['status'] }) | null>(null);
  const inFlight = useRef(false);
  const settle = async (pendingAction: Pending, command: ConfirmedCommand) => {
    if (inFlight.current) return; inFlight.current = true;
    try { const fleet = await pendingAction.run(command); cache.setQueryData(fleetKeys.detail(fleet.id), fleet); await cache.invalidateQueries({ queryKey: fleetKeys.all }); setNotice(pendingAction.done); setPending(null); setCritical(null); setEditing(false); setAdding(false); setPaying(false); }
    finally { inFlight.current = false; }
  };
  if (creating) {
    if (!canManage) return <MembershipFailure retry={() => navigate('/memberships?view=fleets')}/>;
    return <div className="memberships-screen"><PageHeader title={text('New fleet', 'Kampuni mpya')} above={<Breadcrumbs items={[{ label: text('Memberships', 'Uanachama'), to: '/memberships' }, { label: text('Fleets', 'Makampuni'), to: '/memberships?view=fleets' }, { label: text('New fleet', 'Kampuni mpya') }]}/>} subtitle={text('Add the owner first, then the vehicles. The tier follows the number of active vehicles.', 'Ongeza mmiliki kwanza, kisha vyombo. Daraja hufuata idadi ya vyombo vinavyotumika.')}/>
      <Panel title={text('Fleet owner and account', 'Mmiliki na akaunti ya kampuni')}><FleetForm fleet={null} busy={!!newFields} onSubmit={fields => setNewFields(fields)} onCancel={() => navigate('/memberships?view=fleets')}/></Panel>
      {newFields && <ConfirmDialog title={text(`Create fleet ${newFields.name}`, `Unda kampuni ${newFields.name}`)} version={1} currentVersion={1} canConfirm onCancel={() => setNewFields(null)}
        onConfirm={async command => { const { status: _status, ...fields } = newFields; void _status; const fleet = await createFleet(fields, command, command.idempotencyKey); await cache.invalidateQueries({ queryKey: fleetKeys.all }); navigate(`/memberships/fleets/${fleet.id}`, { replace: true }); }}/>}
    </div>;
  }
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <MembershipFailure retry={() => void result.refetch()}/>;
  const fleet = result.data; const quote = fleet.quote; const money = (minor: number) => membershipMoney(minor, locale);
  const tierName = quote.tier ? FLEET_TIER_NAMES[quote.tier] : text('Below fleet minimum', 'Chini ya kiwango cha kampuni');
  const ask = (action: Omit<Pending, 'currentVersion'>) => { setNotice(''); setPending({ ...action, currentVersion: action.version }); };
  const vehicleColumns: ColumnDef<FleetVehicle>[] = [
    { id: 'vehicle', header: text('Vehicle', 'Chombo'), cell: ({ row }) => <span className="fleet-vehicle">{['motorcycle', 'tuktuk', 'car', 'private_car'].includes(row.original.vehicle_type) && <VehicleIcon type={row.original.vehicle_type as 'motorcycle'} size={20}/>}
      <span><strong>{row.original.plate}</strong><small>{typeName(row.original.vehicle_type, text)}{row.original.make ? ` · ${[row.original.make, row.original.model].filter(Boolean).join(' ')}` : ''}</small></span></span> },
    { id: 'ravu', header: text('RAVU ID', 'Kitambulisho cha RAVU'), cell: ({ row }) => <code className="fleet-ravu-id">{row.original.ravu_id}</code> },
    { id: 'driver', header: text('Driver', 'Dereva'), cell: ({ row }) => row.original.driver ? <span>{row.original.driver.display_name} · #{row.original.driver.id}</span> : <span className="muted">{text('No driver linked', 'Hakuna dereva')}</span> },
    { id: 'cover', header: text('Membership', 'Uanachama'), cell: ({ row }) => row.original.status !== 'active' ? <StatusBadge status="neutral" label={text('Inactive', 'Haitumiki')}/>
      : row.original.covered ? <StatusBadge status="success" label={text('Covered', 'Imelipiwa')}/> : <StatusBadge status="pending" label={text('Not covered until next payment', 'Haijalipiwa hadi malipo yajayo')}/> },
    ...(canManage ? [{ id: 'actions', header: text('Actions', 'Hatua'), cell: ({ row }: { row: { original: FleetVehicle } }) => <VehicleActions fleet={fleet} vehicle={row.original} ask={ask}/> }] : []),
  ];
  return <div className="memberships-screen fleet-screen">
    <PageHeader title={fleet.name} above={<Breadcrumbs items={[{ label: text('Memberships', 'Uanachama'), to: '/memberships' }, { label: text('Fleets', 'Makampuni'), to: '/memberships?view=fleets' }, { label: fleet.name }]}/>}
      subtitle={[fleet.owner_name, fleet.owner_phone_masked, fleet.area_code].filter(Boolean).join(' · ')} meta={<StatusBadge status={statusTone(fleet.status)} label={statusLabel(fleet.status, text)}/>}/>
    {notice && <ActionToast message={notice}/>}
    <Panel title={text('Annual fleet membership', 'Uanachama wa mwaka wa kampuni')} className="fleet-billing">
      <dl className="fleet-facts">
        <div><dt>{text('Tier', 'Daraja')}</dt><dd>{tierName}</dd></div>
        <div><dt>{text('Active vehicles', 'Vyombo hai')}</dt><dd>{quote.active_vehicles}</dd></div>
        <div><dt>{text('Paid through', 'Imelipiwa hadi')}</dt><dd>{fleet.paid_through ? membershipDate(fleet.paid_through, locale) : text('Not paid yet', 'Bado haijalipwa')}</dd></div>
      </dl>
      {quote.total_minor !== null && quote.account_fee_minor !== null && quote.vehicle_fee_minor !== null
        ? <p className="fleet-formula"><span>{text('Account fee', 'Ada ya akaunti')} {money(quote.account_fee_minor)}</span><span aria-hidden="true">+</span><span>{quote.active_vehicles} × {money(quote.vehicle_fee_minor)}</span><span aria-hidden="true">=</span><strong>{money(quote.total_minor)} {text('a year', 'kwa mwaka')}</strong>{quote.negotiated && <small>{text('Negotiated Enterprise terms', 'Masharti ya Enterprise yaliyokubaliwa')}</small>}</p>
        : <p className="fleet-unavailable">{quote.unavailable_reason === 'below_fleet_minimum' ? text('Add at least 2 active vehicles to price this fleet. A single vehicle takes an individual plan.', 'Ongeza angalau vyombo 2 vinavyotumika ili kupata bei. Chombo kimoja huchukua mpango binafsi.')
          : text('Enterprise fleet: record the negotiated account and per-vehicle fees under Fleet details before taking payment.', 'Kampuni ya Enterprise: rekodi ada za akaunti na kwa kila chombo zilizokubaliwa kwenye Taarifa za kampuni kabla ya kupokea malipo.')}</p>}
      {canRecord && quote.total_minor !== null && fleet.status === 'active' && (paying
        ? <PaymentForm fleet={fleet} onCancel={() => setPaying(false)} onReview={reference => ask({ title: text(`Record ${money(quote.total_minor!)} for ${fleet.name} · ${reference}`, `Rekodi ${money(quote.total_minor!)} kwa ${fleet.name} · ${reference}`), version: fleet.version, critical: true,
            run: command => recordFleetPayment(fleet.id, { payment_reference: reference, amount_minor: quote.total_minor! }, command, command.idempotencyKey),
            done: text('Payment recorded. Covered vehicles’ drivers are members through the fleet.', 'Malipo yamerekodiwa. Madereva wa vyombo vilivyolipiwa ni wanachama kupitia kampuni.') })}/>
        : <Button onClick={() => setPaying(true)}>{text('Record annual payment…', 'Rekodi malipo ya mwaka…')}</Button>)}
    </Panel>
    <Panel title={text(`Vehicles (${fleet.vehicles.length})`, `Vyombo (${fleet.vehicles.length})`)} className="membership-queue fleet-vehicles">
      {canManage && fleet.status === 'active' && (adding ? <VehicleForm onCancel={() => setAdding(false)} onReview={fields => ask({ title: text(`Add ${fields.plate} to ${fleet.name}`, `Ongeza ${fields.plate} kwenye ${fleet.name}`), version: fleet.version,
        run: command => addFleetVehicle(fleet.id, fields, command, command.idempotencyKey), done: text(`${fields.plate} added with its own RAVU ID.`, `${fields.plate} kimeongezwa na kitambulisho chake cha RAVU.`) })}/>
        : <Button kind="secondary" onClick={() => setAdding(true)}>{text('Add vehicle', 'Ongeza chombo')}</Button>)}
      <DataTable rows={fleet.vehicles} columns={vehicleColumns} filterable={false} externalPagination previousTimestamp={null} loading={result.isFetching}
        emptyMessage={text('No vehicles yet. Each vehicle gets its own RAVU ID.', 'Bado hakuna vyombo. Kila chombo hupata kitambulisho chake cha RAVU.')}/>
    </Panel>
    {fleet.benefits.length > 0 && <Panel title={text(`What ${tierName} includes`, `${tierName} inajumuisha nini`)}><ul className="fleet-benefit-list">{fleet.benefits.map(line => <li key={line.en}>{text(line.en, line.sw)}</li>)}</ul></Panel>}
    <Panel title={text('Paid periods', 'Vipindi vilivyolipiwa')}>
      {fleet.periods.length === 0 ? <p className="membership-caption">{text('No payment recorded yet.', 'Bado hakuna malipo yaliyorekodiwa.')}</p>
        : <div className="fleet-table-scroll" role="region" aria-label={text('Paid periods table', 'Jedwali la vipindi vilivyolipiwa')} tabIndex={0}><table className="fleet-table"><caption className="visually-hidden">{text('Paid periods', 'Vipindi vilivyolipiwa')}</caption>
          <thead><tr><th scope="col" className="row-number">#</th><th scope="col">{text('Period', 'Kipindi')}</th><th scope="col">{text('Tier', 'Daraja')}</th><th scope="col">{text('Vehicles', 'Vyombo')}</th><th scope="col">{text('Total', 'Jumla')}</th><th scope="col">{text('Reference', 'Kumbukumbu')}</th></tr></thead>
          <tbody>{fleet.periods.map((period, index) => <tr key={period.id}><td className="row-number">{index + 1}</td><th scope="row">{membershipDate(period.starts_at, locale)} → {membershipDate(period.ends_at, locale)}</th><td>{FLEET_TIER_NAMES[period.tier]}</td>
            <td>{period.vehicle_count}</td><td>{money(period.total_minor)} <small className="muted">({money(period.account_fee_minor)} + {period.vehicle_count} × {money(period.vehicle_fee_minor)})</small></td><td><code>{period.payment_reference}</code></td></tr>)}</tbody></table></div>}
    </Panel>
    {canManage && <Panel title={text('Fleet details', 'Taarifa za kampuni')}>
      {editing ? <FleetForm fleet={fleet} busy={!!pending} onCancel={() => setEditing(false)} onSubmit={fields => ask({ title: text(`Save changes to ${fleet.name}`, `Hifadhi mabadiliko ya ${fleet.name}`), version: fleet.version,
        run: command => updateFleet(fleet.id, fields, command, command.idempotencyKey), done: text('Fleet details saved.', 'Taarifa za kampuni zimehifadhiwa.') })}/>
        : <Button kind="secondary" onClick={() => setEditing(true)}>{text('Edit fleet details', 'Hariri taarifa za kampuni')}</Button>}
    </Panel>}
    {pending && !critical && <ConfirmDialog title={pending.title} version={pending.version} currentVersion={pending.currentVersion} canConfirm onCancel={() => setPending(null)}
      onConfirm={async command => { if (pending.critical) setCritical({ pending, command }); else await settle(pending, command); }}/>}
    {critical && <CriticalActionDialog action="payments.reconcile" actionLabel={critical.pending.title} contextKey={`fleet-payment:${fleet.id}:${fleet.version}`}
      onCancel={() => { setCritical(null); setPending(null); }} onVerified={() => { void settle(critical.pending, critical.command).catch(() => setNotice(text('The payment was not recorded. Reload the fleet and try again.', 'Malipo hayakurekodiwa. Pakia kampuni upya ujaribu tena.'))); }}/>}
  </div>;
}

function PaymentForm({ fleet, onReview, onCancel }: { fleet: FleetDetail; onReview: (reference: string) => void; onCancel: () => void }) {
  const { text, locale } = useMembershipCopy(); const [reference, setReference] = useState(''); const [error, setError] = useState(false);
  return <form className="fleet-inline-form" noValidate onSubmit={event => { event.preventDefault(); const value = reference.trim(); const bad = !/^[A-Za-z0-9][A-Za-z0-9_.:/-]{2,119}$/.test(value); setError(bad); if (!bad) onReview(value); }}>
    <p className="membership-caption">{text(`Record a payment received outside the app for exactly ${membershipMoney(fleet.quote.total_minor ?? 0, locale)}. It covers the ${fleet.quote.active_vehicles} vehicles active now for one year, starting when the current period ends. Your password is required.`,
      `Rekodi malipo yaliyopokelewa nje ya programu kwa kiasi kamili cha ${membershipMoney(fleet.quote.total_minor ?? 0, locale)}. Yanalipia vyombo ${fleet.quote.active_vehicles} vinavyotumika sasa kwa mwaka mmoja, kuanzia kipindi cha sasa kinapoisha. Nenosiri lako linahitajika.`)}</p>
    <label>{text('Payment reference (bank or mobile money)', 'Kumbukumbu ya malipo (benki au pesa kwa simu)')}<input value={reference} onChange={event => setReference(event.target.value)} maxLength={120} autoComplete="off" spellCheck={false}/></label>
    {error && <p role="alert">{text('Enter the payment reference: 3–120 letters, digits or _ . : / -', 'Weka kumbukumbu ya malipo: herufi, tarakimu au _ . : / - 3–120')}</p>}
    <div className="membership-editor-actions"><Button type="submit">{text('Review payment', 'Kagua malipo')}</Button><Button kind="secondary" type="button" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button></div>
  </form>;
}

function VehicleForm({ onReview, onCancel }: { onReview: (fields: { vehicle_type: FleetVehicleType; plate: string; make: string | null; model: string | null; driver_account_id: number | null }) => void; onCancel: () => void }) {
  const { text } = useMembershipCopy();
  const [values, setValues] = useState({ vehicle_type: 'motorcycle' as FleetVehicleType, plate: '', make: '', model: '', driver: '' }); const [error, setError] = useState(false);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues(current => ({ ...current, [key]: event.target.value }));
  return <form className="fleet-inline-form fleet-form-grid" noValidate onSubmit={event => {
    event.preventDefault(); const plate = values.plate.trim().toUpperCase().replace(/\s+/g, ' '); const driver = values.driver.trim();
    const bad = !/^[A-Z0-9 -]{3,20}$/.test(plate) || (driver !== '' && !/^\d{1,18}$/.test(driver)); setError(bad);
    if (!bad) onReview({ vehicle_type: values.vehicle_type, plate, make: values.make.trim() || null, model: values.model.trim() || null, driver_account_id: driver ? Number(driver) : null });
  }}>
    <label>{text('Vehicle type', 'Aina ya chombo')}<Select value={values.vehicle_type} onChange={set('vehicle_type')}>{FLEET_TYPES.map(item => <option key={item.id} value={item.id}>{text(...item.name)}</option>)}</Select></label>
    <label>{text('Plate number', 'Namba ya usajili')}<input value={values.plate} onChange={set('plate')} maxLength={20} autoCapitalize="characters" spellCheck={false}/></label>
    <label>{text('Make · optional', 'Muundo · hiari')}<input value={values.make} onChange={set('make')} maxLength={60}/></label>
    <label>{text('Model · optional', 'Modeli · hiari')}<input value={values.model} onChange={set('model')} maxLength={60}/></label>
    <label>{text('Driver RAVU account ID · optional', 'Namba ya akaunti ya dereva · hiari')}<input value={values.driver} onChange={set('driver')} inputMode="numeric"/></label>
    {error && <p role="alert">{text('Use a plate of 3–20 letters, digits, spaces or dashes, and a numeric driver account ID.', 'Tumia namba ya usajili ya herufi, tarakimu, nafasi au vistari 3–20, na namba ya akaunti ya dereva.')}</p>}
    <div className="membership-editor-actions"><Button type="submit">{text('Review vehicle', 'Kagua chombo')}</Button><Button kind="secondary" type="button" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button></div>
  </form>;
}

function VehicleActions({ fleet, vehicle, ask }: { fleet: FleetDetail; vehicle: FleetVehicle; ask: (action: Omit<Pending, 'currentVersion'>) => void }) {
  const { text } = useMembershipCopy(); const [driver, setDriver] = useState<string | null>(null);
  const driverId = vehicle.driver ? Number(vehicle.driver.id) : null;
  const toggle = vehicle.status === 'active' ? 'inactive' as const : 'active' as const;
  if (driver !== null) return <form className="fleet-driver-form" noValidate onSubmit={event => { event.preventDefault(); const value = driver.trim(); if (value !== '' && !/^\d{1,18}$/.test(value)) return;
    ask({ title: value ? text(`Link driver #${value} to ${vehicle.plate}`, `Unganisha dereva #${value} na ${vehicle.plate}`) : text(`Unlink the driver from ${vehicle.plate}`, `Ondoa dereva kwenye ${vehicle.plate}`), version: vehicle.version,
      run: command => updateFleetVehicle(fleet.id, vehicle.id, { status: vehicle.status, driver_account_id: value ? Number(value) : null }, command, command.idempotencyKey), done: text('Driver updated.', 'Dereva amesasishwa.') }); setDriver(null); }}>
    <label><span className="visually-hidden">{text(`Driver account ID for ${vehicle.plate}`, `Namba ya akaunti ya dereva wa ${vehicle.plate}`)}</span><input value={driver} onChange={event => setDriver(event.target.value)} inputMode="numeric" placeholder={text('Account ID or blank', 'Namba au wazi')}/></label>
    <Button type="submit" kind="secondary">{text('Review', 'Kagua')}</Button><Button type="button" kind="ghost" onClick={() => setDriver(null)}>{text('Cancel', 'Ghairi')}</Button>
  </form>;
  return <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[
    { label: vehicle.driver ? text('Change driver', 'Badilisha dereva') : text('Link driver', 'Unganisha dereva'), icon: vehicle.driver ? 'edit' : 'link', onClick: () => setDriver(driverId ? String(driverId) : '') },
    { label: toggle === 'inactive' ? text('Deactivate', 'Zima') : text('Reactivate', 'Washa tena'), icon: toggle === 'inactive' ? 'pause' : 'restore', onClick: () => ask({ title: toggle === 'inactive' ? text(`Deactivate ${vehicle.plate}`, `Zima ${vehicle.plate}`) : text(`Reactivate ${vehicle.plate}`, `Washa tena ${vehicle.plate}`), version: vehicle.version,
      run: command => updateFleetVehicle(fleet.id, vehicle.id, { status: toggle, driver_account_id: driverId }, command, command.idempotencyKey),
      done: toggle === 'inactive' ? text('Vehicle deactivated. Its driver is no longer a member through the fleet.', 'Chombo kimezimwa. Dereva wake si mwanachama tena kupitia kampuni.') : text('Vehicle reactivated. Its coverage is shown in the Membership column.', 'Chombo kimewashwa tena. Hali ya malipo yake inaonyeshwa kwenye safu ya Uanachama.') }) },
  ]}/>;
}
