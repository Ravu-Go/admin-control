import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslation } from 'react-i18next';
import { loadPlans, loadMemberships, loadMembership, loadProposals, remindMembership, membershipKeys, planBenefits, type Membership, type MembershipPlan } from '../../api/memberships';
import { BenefitList } from './MembershipDrafts';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { covers, VEHICLES, VehicleCoverage, type VehicleType } from './vehicles';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge, ConfirmDialog } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { Tabs, TabPanel } from '../../design/Tabs';
import { Pager } from '../administration/ListToolbar';
import './Memberships.css';

export function useMembershipCopy() { const { i18n } = useTranslation(); return { locale: i18n.language.startsWith('sw') ? 'sw-TZ' : 'en-TZ', text: (en: string, sw: string) => i18n.language.startsWith('sw') ? sw : en }; }
export function useMembershipExpiry(error: unknown) { const { clear } = useStaffSession(); useEffect(() => { if (error instanceof StaffAuthError && [401, 419].includes(error.status)) clear(); }, [error, clear]); }
export function MembershipFailure({ retry }: { retry: () => void }) { const { text } = useMembershipCopy(); return <Panel title={text('Membership data unavailable', 'Taarifa za uanachama hazipatikani')}><p role="alert">{text('Check your access and connection, then reload the current records.', 'Hakiki ruhusa na muunganisho, kisha pakia rekodi za sasa.')}</p><Button kind="secondary" onClick={retry}>{text('Reload', 'Pakia tena')}</Button></Panel>; }
export function membershipMoney(amount: number, locale: string) { return `TZS ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(amount / 100)}`; }
export function membershipDate(value: string, locale: string) { return `${new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' }).format(new Date(value))} EAT`; }
export function MembershipState({ state }: { state: Membership['period_status'] }) {
  const { text } = useMembershipCopy();
  const labels = { active: text('Active', 'Hai'), due_soon: text('Due within 7 days', 'Inaisha ndani ya siku 7'), grace: text('Grace period', 'Muda wa nyongeza'), upcoming: text('Upcoming', 'Unakuja'), inactive: text('Inactive', 'Hauko hai') };
  return <StatusBadge status={state === 'active' ? 'success' : state === 'inactive' ? 'danger' : 'pending'} label={labels[state]}/>;
}
export function DispatchBlockers({ blockers }: { blockers: string[] }) {
  const { text } = useMembershipCopy();
  const labels: Record<string, string> = { account_unavailable: text('Account unavailable', 'Akaunti haipatikani'), phone_unverified: text('Verify phone', 'Thibitisha simu'), vehicle_incomplete: text('Complete vehicle details', 'Kamilisha taarifa za chombo'), membership_inactive: text('Renew annual membership', 'Huisha uanachama wa mwaka'), driver_offline: text('Driver offline', 'Dereva hayupo mtandaoni'), position_stale_or_inaccurate: text('Update accurate location', 'Sasisha eneo sahihi'), driver_busy: text('Driver has an active trip', 'Dereva ana safari inayoendelea') };
  function label(reason: string) {
    if (labels[reason]) return labels[reason];
    const doc = /^document_(.+)_(not_approved|expired|vehicle_mismatch)$/.exec(reason);
    const names: Record<string, string> = { nida: 'NIDA', licence: text('driving licence', 'leseni ya udereva'), latra_licence: text('LATRA licence', 'leseni ya LATRA'), police_report: text('police report', 'taarifa ya polisi'), photo: text('photo', 'picha') };
    return doc ? `${names[doc[1] ?? ''] ?? text('Document', 'Hati')}: ${doc[2] === 'expired' ? text('expired', 'imeisha') : doc[2] === 'vehicle_mismatch' ? text('vehicle mismatch', 'chombo hakilingani') : text('approval required', 'idhini inahitajika')}` : text('Review account eligibility', 'Kagua ustahiki wa akaunti');
  }
  return blockers.length ? <span>{text('Paused', 'Imesitishwa')}<ul className="membership-blockers">{blockers.map(reason => <li key={reason}>{label(reason)}</li>)}</ul></span> : <span>{text('Allowed', 'Inaruhusiwa')}</span>;
}

const views = ['plans', 'active', 'renewals', 'grace'] as const;
export function MembershipsScreen() {
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession(); const cache = useQueryClient();
  const [params, setParams] = useSearchParams(); const raw = params.get('view'); const view = views.includes(raw as typeof views[number]) ? raw as typeof views[number] : 'plans';
  const page = /^[1-9]\d{0,5}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1; const area = params.get('area_code') ?? '';
  const status = view === 'active' ? 'active' : view === 'grace' ? 'grace' : view === 'renewals' ? params.get('status') === 'expired' ? 'expired' : 'renewing' : 'all';
  const canManagePlans = !!session?.permissions.includes('plans.manage'); const canSeeProposals = canManagePlans || !!session?.permissions.includes('plans.approve');
  const proposals = useQuery({ queryKey: membershipKeys.proposals(1), queryFn: ({ signal }) => loadProposals(1, signal), retry: false, refetchInterval: 30_000, enabled: canSeeProposals && view === 'plans' });
  const waiting = proposals.data?.data.filter(item => item.status === 'pending' || item.status === 'approved').length ?? 0;
  const plans = useQuery({ queryKey: membershipKeys.plans, queryFn: ({ signal }) => loadPlans(signal), retry: false, refetchInterval: 30_000 });
  const list = useQuery({ queryKey: membershipKeys.list(status, page, area), queryFn: ({ signal }) => loadMemberships(status, page, area, signal), retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(plans.error ?? list.error);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null); const [reminder, setReminder] = useState<Membership | null>(null); const [notice, setNotice] = useState('');
  const change = (key: string, value: string) => { setReminder(null); setSelectedPlan(null); setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); if (key !== 'page') next.delete('page'); return next; }); };
  const columns: ColumnDef<Membership>[] = [
    { header: text('Member', 'Mwanachama'), accessorKey: 'display_name', cell: ({ row }) => <strong>{row.original.display_name} · #{row.original.account_id}</strong> },
    { header: text('Tier', 'Daraja'), accessorKey: 'plan_code' },
    { header: text('Renewal date', 'Tarehe ya kuhuisha'), accessorKey: 'ends_at', cell: ({ row }) => membershipDate(row.original.ends_at, locale) },
    { header: text('Status', 'Hali'), accessorKey: 'period_status', cell: ({ row }) => <MembershipState state={row.original.period_status}/> },
    { header: text('Dispatch', 'Ugawaji'), id: 'dispatch', cell: ({ row }) => <DispatchBlockers blockers={row.original.dispatch_blockers}/> },
    { header: text('Action', 'Hatua'), id: 'action', cell: ({ row }) => <div className="membership-row-actions"><Link to={`/memberships/${row.original.id}`}>{text('Open renewal', 'Fungua uhuishaji')}</Link>{session?.permissions.includes('memberships.manage') && <Button kind="ghost" disabled={list.isFetching} onClick={() => { setNotice(''); setReminder(row.original); }}>{text('Send reminder', 'Tuma ukumbusho')}</Button>}</div> },
  ];
  const rawVehicle = params.get('vehicle'); const vehicle: VehicleType | 'all' = VEHICLES.some(item => item.id === rawVehicle) ? rawVehicle as VehicleType : 'all';
  const shownPlans = plans.data && !plans.isError ? plans.data.data.filter(plan => vehicle === 'all' || covers(plan.vehicle_types, vehicle)) : [];
  const vehicleName = VEHICLES.find(item => item.id === vehicle)?.name;
  const planDetail = !plans.isError ? plans.data?.data.find(plan => plan.id === selectedPlan) : undefined;
  return <div className="memberships-screen"><PageHeader title={text('Membership plans', 'Mipango ya uanachama')} subtitle={text('Annual billing · Monthly equivalents are comparisons, not instalments · Carrier fees depend on provider', 'Malipo ya mwaka · Viwango vya mwezi ni vya kulinganisha, si awamu · Ada hutegemea mtoa huduma')}/>
    <div className="membership-toolbar"><Tabs idPrefix="memberships" label={text('Membership views', 'Mionekano ya uanachama')} items={[{ id: 'plans', label: text('Plans', 'Mipango') }, { id: 'active', label: text('Active members', 'Wanachama hai') }, { id: 'renewals', label: text('Renewals', 'Uhuishaji') }, { id: 'grace', label: text('Grace period', 'Muda wa nyongeza') }]} value={view} onChange={value => change('view', value)}/><div className="membership-toolbar-actions">{canSeeProposals && <Link className="button secondary" to="/memberships/drafts">{text('Plan proposals', 'Mapendekezo ya mipango')}{waiting > 0 && <span className="membership-count" aria-label={text(`${waiting} waiting`, `${waiting} yanasubiri`)}>{waiting}</span>}</Link>}{canManagePlans && <Link className="button primary" to="/memberships/drafts?new=1">{text('Add plan', 'Ongeza mpango')}</Link>}</div></div>
    <TabPanel id={view} idPrefix="memberships">
      {view === 'plans' && (plans.isPending ? <LoadingState previousTimestamp={null}/> : plans.isError ? <MembershipFailure retry={() => void plans.refetch()}/> : plans.data.data.length === 0 ? <Panel title={text('No membership plans published yet', 'Hakuna mpango wa uanachama uliochapishwa bado')} className="membership-empty"><p>{text('Drivers cannot buy a membership until a plan is published. Add a plan with its price and benefits; another administrator approves it before it goes live.', 'Madereva hawawezi kununua uanachama hadi mpango uchapishwe. Ongeza mpango pamoja na bei na manufaa yake; msimamizi mwingine huuidhinisha kabla haujaanza kutumika.')}</p>{canManagePlans && <Link className="button primary" to="/memberships/drafts?new=1">{text('Add plan', 'Ongeza mpango')}</Link>}</Panel> : <><div className="membership-plan-filter"><SegmentedFilter label={text('Vehicle category', 'Aina ya chombo')} value={vehicle} onChange={id => change('vehicle', id === 'all' ? '' : id)}
        options={[{ id: 'all', label: text('All vehicles', 'Vyombo vyote') }, ...VEHICLES.map(item => ({ id: item.id, label: text(...item.name) }))]}/>
        <p className="membership-caption" role="status">{vehicle === 'all' ? text(`${plans.data.data.length} plans`, `Mipango ${plans.data.data.length}`) : text(`${shownPlans.length} of ${plans.data.data.length} plans offered to ${vehicleName?.[0]} drivers`, `Mipango ${shownPlans.length} kati ya ${plans.data.data.length} kwa madereva wa ${vehicleName?.[1]}`)}</p></div>
      {shownPlans.length === 0 ? <Panel title={text(`No plan covers ${vehicleName?.[0]} yet`, `Hakuna mpango wa ${vehicleName?.[1]} bado`)} className="membership-empty"><p>{text('Drivers with this vehicle cannot buy a membership until a plan covers it. Edit a plan to add this vehicle, or add a new plan.', 'Madereva wenye chombo hiki hawawezi kununua uanachama hadi mpango ukihusishe. Hariri mpango kuongeza chombo hiki, au ongeza mpango mpya.')}</p>{canManagePlans && <Link className="button primary" to="/memberships/drafts?new=1">{text('Add plan', 'Ongeza mpango')}</Link>}</Panel>
      : <div className="membership-plan-grid">{shownPlans.map(plan => <PlanCard key={plan.id} plan={plan} open={selectedPlan === plan.id} onToggle={() => setSelectedPlan(selectedPlan === plan.id ? null : plan.id)} canEdit={canManagePlans}/>)}</div>}</>)}
      {planDetail && <Panel title={`${planDetail.code} · ${planDetail.name} · ${text('Annual plan', 'Mpango wa mwaka')}`}>{planBenefits(planDetail.benefits).length ? <BenefitList items={planBenefits(planDetail.benefits)} bilingual/> : <p>{text('Tier benefits await business approval.', 'Manufaa ya daraja yanasubiri idhini ya biashara.')}</p>}<p>{planDetail.grace_status === 'approved' ? text(`Approved grace: ${planDetail.grace_days} days. Dispatch remains paused after membership expiry.`, `Muda wa nyongeza ulioidhinishwa: siku ${planDetail.grace_days}. Ugawaji husimama baada ya uanachama kuisha.`) : text('Grace duration awaits policy approval.', 'Muda wa nyongeza unasubiri idhini ya sera.')}</p><p>{text('No automatic debit. Renewal requires confirmed payment.', 'Hakuna makato ya moja kwa moja. Uhuishaji unahitaji malipo yaliyothibitishwa.')}</p></Panel>}
      <div className="membership-filters"><label>{text('Area', 'Eneo')}<select value={area} disabled={!list.data || list.isFetching} onChange={event => change('area_code', event.target.value)}><option value="">{text('All permitted areas', 'Maeneo yote yenye ruhusa')}</option>{area && !list.data?.meta.areas.includes(area) && <option value={area}>{area}</option>}{list.data?.meta.areas.map(value => <option key={value}>{value}</option>)}</select></label>{view === 'renewals' && <label>{text('Renewal status', 'Hali ya uhuishaji')}<select value={status} onChange={event => change('status', event.target.value)}><option value="renewing">{text('Due within 7 days', 'Inaisha ndani ya siku 7')}</option><option value="expired">{text('Lapsed', 'Imeisha')}</option></select></label>}<p className="membership-caption" role="status">{list.isFetching ? text('Refreshing current records…', 'Inapakia rekodi za sasa…') : text('Refreshes every 30 seconds', 'Hupakia kila sekunde 30')}</p></div>
      {notice && <p role="status">{notice}</p>}
      {view === 'grace' && <p className="membership-caption">{text('Only independently approved grace policies are shown. A lapsed membership pauses dispatch.', 'Sera za nyongeza zilizoidhinishwa kwa kujitegemea pekee huonyeshwa. Uanachama ulioisha husimamisha ugawaji.')}</p>}
      {list.isPending ? <LoadingState previousTimestamp={null}/> : list.isError ? <MembershipFailure retry={() => void list.refetch()}/> : <Panel title={text('Renewals and dispatch eligibility', 'Uhuishaji na ustahiki wa ugawaji')} className="membership-queue"><DataTable scrollLabel={text('Membership renewals table', 'Jedwali la uhuishaji wa uanachama')} emptyMessage={text('No memberships match these filters.', 'Hakuna uanachama unaolingana na vichujio hivi.')} rows={list.data.data} columns={columns.map(column => ({ ...column, enableSorting: false }))} externalPagination filterable={false} loading={list.isFetching} previousTimestamp={null}/><Pager page={page} last={list.data.meta.pagination.last_page} onPage={value => change('page', String(value))} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/><p className="membership-caption">{text('No auto-debit assumed. Grace duration and detailed tier entitlements require policy sign-off.', 'Hakuna makato ya moja kwa moja. Muda wa nyongeza na manufaa ya daraja huhitaji idhini ya sera.')}</p></Panel>}
    </TabPanel>
    {reminder && <ConfirmDialog title={text(`Send an in-app renewal reminder to ${reminder.display_name}`, `Tuma ukumbusho wa uhuishaji kwa ${reminder.display_name}`)} version={reminder.version} currentVersion={list.isError ? -1 : list.data?.data.find(row => row.id === reminder.id)?.version ?? -1} canConfirm={!!session?.permissions.includes('memberships.manage') && !list.isFetching} onCancel={() => setReminder(null)} onConfirm={async command => { const result = await remindMembership(reminder.id, command, command.idempotencyKey); setReminder(null); setNotice(result.delivery === 'in_app' ? text('In-app reminder recorded. This does not confirm that it was read.', 'Ukumbusho umerekodiwa kwenye programu. Hii haithibitishi kuwa umesomwa.') : text('Reminder suppressed by account status or notification preference.', 'Ukumbusho umezuiwa na hali ya akaunti au mapendeleo ya arifa.')); await cache.invalidateQueries({ queryKey: membershipKeys.all }); }}/ >}
  </div>;
}

const TAGLINES: Record<string, [string, string]> = { BASIC: ['Start with RAVU', 'Anza na RAVU'], PRO: ['Earn more with RAVU', 'Pata zaidi na RAVU'], ELITE: ['Build your business with RAVU', 'Jenga biashara yako na RAVU'] };
function PlanCard({ plan, open, onToggle, canEdit }: { plan: MembershipPlan; open: boolean; onToggle: () => void; canEdit: boolean }) {
  const { text, locale } = useMembershipCopy(); const benefits = planBenefits(plan.benefits); const tagline = TAGLINES[plan.code];
  return <Panel title={plan.code} className="membership-plan">{!plan.active && <StatusBadge status="danger" label={text('Retired', 'Imestaafishwa')}/>}<p className="membership-price">{membershipMoney(plan.annual_price_minor, locale)}</p><p className="membership-caption">{text('per year', 'kwa mwaka')} · ≈ {membershipMoney(Math.round(plan.annual_price_minor / 1200) * 100, locale)} / {text('month', 'mwezi')}</p>
    <VehicleCoverage types={plan.vehicle_types}/>
    <h3>{tagline ? text(...tagline) : plan.name}</h3>
    {benefits.length ? <BenefitList items={benefits}/> : <p className="membership-caption membership-benefit-pending">{text('Benefit matrix: business approval pending', 'Manufaa: yanasubiri idhini ya biashara')}</p>}
    <div className="membership-plan-actions"><Button kind="secondary" onClick={onToggle} aria-expanded={open}>{text('View plan', 'Angalia mpango')}</Button>{canEdit && <Link className="button secondary" to={`/memberships/drafts?plan=${encodeURIComponent(plan.code)}`} aria-label={text(`Edit ${plan.code} plan and benefits`, `Hariri mpango wa ${plan.code} na manufaa`)}>{text('Edit', 'Hariri')}</Link>}</div>
  </Panel>;
}

export function MembershipReview() {
  const { membershipId = '' } = useParams(); const { text, locale } = useMembershipCopy(); const { session } = useStaffSession();
  const result = useQuery({ queryKey: membershipKeys.detail(membershipId), queryFn: ({ signal }) => loadMembership(membershipId, signal), retry: false, refetchInterval: 30_000 }); useMembershipExpiry(result.error);
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <MembershipFailure retry={() => void result.refetch()}/>;
  const member = result.data.data;
  return <div className="memberships-screen"><PageHeader title={`${text('Membership', 'Uanachama')} · ${member.display_name}`} above={<Link to="/memberships">{text('Back to memberships', 'Rudi kwenye uanachama')}</Link>} subtitle={text('Confirmed renewal history · No automatic debit', 'Historia ya uhuishaji uliothibitishwa · Hakuna makato ya moja kwa moja')}/><div className="membership-review-grid"><Panel title={text('Current membership', 'Uanachama wa sasa')}><dl className="membership-facts"><dt>{text('Tier', 'Daraja')}</dt><dd>{member.plan_code}</dd><dt>{text('Membership', 'Uanachama')}</dt><dd><MembershipState state={member.period_status}/></dd><dt>{text('Account status', 'Hali ya akaunti')}</dt><dd>{{ active: text('Active', 'Hai'), suspended: text('Suspended', 'Imesimamishwa'), pending: text('Pending', 'Inasubiri'), deleted: text('Deleted', 'Imefutwa') }[member.account_status] ?? text('Review account', 'Kagua akaunti')}</dd><dt>{text('Paid through', 'Imelipiwa hadi')}</dt><dd>{membershipDate(member.ends_at, locale)}</dd><dt>{text('Dispatch', 'Ugawaji')}</dt><dd><DispatchBlockers blockers={member.dispatch_blockers}/></dd></dl>{session?.permissions.includes('accounts.read') && <Link to={`/accounts/${member.account_id}`}>{text('Open account', 'Fungua akaunti')}</Link>}</Panel><Panel title={text('Confirmed annual renewals', 'Uhuishaji wa mwaka uliothibitishwa')}>{member.renewals.length ? <ol className="membership-history">{member.renewals.map(renewal => <li key={renewal.id}><strong>{membershipMoney(renewal.annual_price_minor, locale)}</strong><p>{membershipDate(renewal.starts_at, locale)} → {membershipDate(renewal.ends_at, locale)}</p><small>{text('Payment record', 'Rekodi ya malipo')} #{renewal.payment_id}</small></li>)}</ol> : <p>{text('No renewal history has been recorded here. Older source payments are not backfilled as confirmed renewals.', 'Hakuna historia ya uhuishaji iliyorekodiwa hapa. Malipo ya zamani hayajajazwa kama uhuishaji uliothibitishwa.')}</p>}<p className="membership-caption">{text('Annual price is separate from carrier fees, captured funds and refunds. This history is not a payment reconciliation.', 'Bei ya mwaka ni tofauti na ada, fedha zilizopokelewa na marejesho. Historia hii si upatanisho wa malipo.')}</p></Panel></div></div>;
}
