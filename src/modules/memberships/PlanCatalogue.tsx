import { Link } from 'react-router-dom';
import { planBenefits, type FleetDiscount, type MembershipPlan } from '../../api/memberships';
import { Button, Panel, StatusBadge } from '../../design/components';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { BenefitList } from './MembershipDrafts';
import { membershipMoney, useMembershipCopy } from './MembershipsScreen';
import { VEHICLES, VehicleCoverage, VehicleIcon, type VehicleType } from './vehicles';

export type FeeView = 'annual' | 'monthly';
/** Monthly equivalent in minor units, rounded to whole shillings (annual / 12): a comparison, never an instalment. */
export const monthlyMinor = (annualMinor: number) => Math.round(annualMinor / 1200) * 100;

const TAGLINES: Record<string, [string, string]> = { BASIC: ['Start with RAVU', 'Anza na RAVU'], PRO: ['Earn more with RAVU', 'Pata zaidi na RAVU'], ELITE: ['Build your business with RAVU', 'Jenga biashara yako na RAVU'] };
const byPrice = (a: MembershipPlan, b: MembershipPlan) => a.annual_price_minor - b.annual_price_minor;

function Fee({ annualMinor, fees }: { annualMinor: number; fees: FeeView }) {
  const { text, locale } = useMembershipCopy();
  return fees === 'annual'
    ? <><p className="membership-price">{membershipMoney(annualMinor, locale)}</p><p className="membership-caption">{text('per year', 'kwa mwaka')} · ≈ {membershipMoney(monthlyMinor(annualMinor), locale)} / {text('month', 'mwezi')}</p></>
    : <><p className="membership-price">{membershipMoney(monthlyMinor(annualMinor), locale)}<span className="membership-price-unit"> / {text('month', 'mwezi')}</span></p>
      <p className="membership-caption">{text('monthly equivalent', 'kiwango cha mwezi')} · {membershipMoney(annualMinor, locale)} {text('paid yearly', 'hulipwa kwa mwaka')}</p></>;
}

function PlanCard({ plan, fees, open, onToggle, canEdit }: { plan: MembershipPlan; fees: FeeView; open: boolean; onToggle: () => void; canEdit: boolean }) {
  const { text } = useMembershipCopy(); const benefits = planBenefits(plan.benefits); const tagline = TAGLINES[plan.code];
  return <Panel title={tagline ? plan.code : plan.name} className={`membership-plan${plan.active ? '' : ' is-retired'}`}>
    {!plan.active && <StatusBadge status="danger" label={text('Retired', 'Imestaafishwa')}/>}
    {!tagline && <p className="membership-plan-code">{plan.code}</p>}
    <Fee annualMinor={plan.annual_price_minor} fees={fees}/>
    <VehicleCoverage types={plan.vehicle_types}/>
    {tagline && <h3>{text(...tagline)}</h3>}
    {benefits.length ? <BenefitList items={benefits}/> : <p className="membership-caption membership-benefit-pending">{text('Benefit matrix: business approval pending', 'Manufaa: yanasubiri idhini ya biashara')}</p>}
    <div className="membership-plan-actions"><Button kind="secondary" onClick={onToggle} aria-expanded={open}>{text('View plan', 'Angalia mpango')}</Button>{canEdit && <Link className="button secondary" to={`/memberships/drafts?plan=${encodeURIComponent(plan.code)}`} aria-label={text(`Edit ${plan.code} plan and benefits`, `Hariri mpango wa ${plan.code} na manufaa`)}>{text('Edit', 'Hariri')}</Link>}</div>
  </Panel>;
}

/** Plans grouped into one pricing table per vehicle category, with retired plans folded away and the fleet discount policy. */
export function PlanCatalogue({ plans, fleet, canManage, selected, onSelect, vehicle, onVehicle, fees, onFees }: {
  plans: MembershipPlan[]; fleet: FleetDiscount[]; canManage: boolean; selected: string | null; onSelect: (id: string | null) => void;
  vehicle: VehicleType | 'all'; onVehicle: (vehicle: VehicleType | 'all') => void; fees: FeeView; onFees: (fees: FeeView) => void;
}) {
  const { text, locale } = useMembershipCopy();
  const selling = plans.filter(plan => plan.active).sort(byPrice);
  const retired = plans.filter(plan => !plan.active).sort(byPrice);
  const open = selling.filter(plan => plan.vehicle_types === null);
  const categories = vehicle === 'all' ? VEHICLES : VEHICLES.filter(item => item.id === vehicle);
  const offered = vehicle === 'all' ? selling : selling.filter(plan => plan.vehicle_types === null || plan.vehicle_types.includes(vehicle));
  const name = VEHICLES.find(item => item.id === vehicle)?.name;
  const card = (plan: MembershipPlan) => <PlanCard key={plan.id} plan={plan} fees={fees} open={selected === plan.id} onToggle={() => onSelect(selected === plan.id ? null : plan.id)} canEdit={canManage}/>;
  // The example uses the cheapest plan of the chosen (or first priced) category, so staff see what a fleet would pay per vehicle.
  const example = categories.map(item => selling.find(plan => plan.vehicle_types?.includes(item.id))).find(Boolean);
  const money = (annualMinor: number) => membershipMoney(fees === 'annual' ? annualMinor : monthlyMinor(annualMinor), locale) + (fees === 'annual' ? ` / ${text('year', 'mwaka')}` : ` / ${text('month', 'mwezi')}`);
  return <div className="plan-catalogue">
    <div className="membership-plan-filter">
      <SegmentedFilter label={text('Vehicle category', 'Aina ya chombo')} value={vehicle} onChange={id => onVehicle(id as VehicleType | 'all')}
        options={[{ id: 'all', label: text('All vehicles', 'Vyombo vyote') }, ...VEHICLES.map(item => ({ id: item.id, label: text(...item.name) }))]}/>
      <SegmentedFilter label={text('Show fees', 'Onyesha ada')} value={fees} onChange={id => onFees(id as FeeView)}
        options={[{ id: 'annual', label: text('Annual', 'Kwa mwaka') }, { id: 'monthly', label: text('Monthly', 'Kwa mwezi') }]}/>
    </div>
    <p className="membership-caption" role="status">{vehicle === 'all' ? text(`${selling.length} plans on sale${retired.length ? ` · ${retired.length} retired` : ''}`, `Mipango ${selling.length} inauzwa${retired.length ? ` · ${retired.length} imestaafishwa` : ''}`)
      : text(`${offered.length} of ${selling.length} plans offered to ${name?.[0]} drivers`, `Mipango ${offered.length} kati ya ${selling.length} kwa madereva wa ${name?.[1]}`)}
      {fees === 'monthly' && ` · ${text('Monthly figures are comparisons; members pay once a year.', 'Viwango vya mwezi ni vya kulinganisha; wanachama hulipa mara moja kwa mwaka.')}`}</p>
    {vehicle !== 'all' && offered.length === 0 && <Panel title={text(`No plan covers ${name?.[0]} yet`, `Hakuna mpango wa ${name?.[1]} bado`)} className="membership-empty"><p>{text('Drivers with this vehicle cannot buy a membership until a plan covers it. Edit a plan to add this vehicle, or add a new plan.', 'Madereva wenye chombo hiki hawawezi kununua uanachama hadi mpango ukihusishe. Hariri mpango kuongeza chombo hiki, au ongeza mpango mpya.')}</p>
      {canManage && <Link className="button primary" to={`/memberships/drafts?new=1&vehicle=${vehicle}`}>{text('Add plan', 'Ongeza mpango')}</Link>}</Panel>}
    {categories.map(item => {
      const own = selling.filter(plan => plan.vehicle_types?.includes(item.id));
      // With one category chosen and nothing for it, the empty panel above already says so.
      if (!own.length && vehicle !== 'all') return null;
      return <section key={item.id} className="plan-category" aria-labelledby={`plan-category-${item.id}`}>
        <header><VehicleIcon type={item.id} size={28}/><div><h2 id={`plan-category-${item.id}`}>{text(...item.name)}</h2><p>{text(...item.hint)}</p></div></header>
        {own.length ? <div className="membership-plan-grid">{own.map(card)}</div>
          : <p className="plan-category-empty">{text('No plan for these drivers yet.', 'Bado hakuna mpango kwa madereva hawa.')}{canManage && <> <Link to={`/memberships/drafts?new=1&vehicle=${item.id}`}>{text('Add a plan', 'Ongeza mpango')}</Link></>}</p>}
      </section>;
    })}
    {open.length > 0 && (vehicle === 'all' || offered.length > 0) && <section className="plan-category" aria-labelledby="plan-category-open">
      <header><div><h2 id="plan-category-open">{text('Open to every vehicle', 'Wazi kwa vyombo vyote')}</h2><p>{text('Published before vehicle coverage existed. Edit to set coverage, or retire.', 'Ilichapishwa kabla ya kuweka vyombo. Hariri kuweka vyombo, au staafisha.')}</p></div></header>
      <div className="membership-plan-grid">{open.map(card)}</div>
    </section>}
    {retired.length > 0 && <details className="plan-retired"><summary>{text(`Retired plans (${retired.length})`, `Mipango iliyostaafishwa (${retired.length})`)}<small>{text('No longer sold. Members keep the period they paid for.', 'Haiuzwi tena. Wanachama hubaki na kipindi walicholipia.')}</small></summary>
      <div className="membership-plan-grid">{retired.map(card)}</div></details>}
    {fleet.length > 0 && <Panel title={text('Fleet membership discounts', 'Punguzo la uanachama wa makampuni')} className="fleet-discounts"
      info={<p>{text('Fleet owners pay each vehicle’s category price less a discount that grows with fleet size. This is recorded policy: fleet accounts and checkout are not available yet.', 'Wamiliki wa makampuni hulipa bei ya kila chombo kulingana na aina yake ukiondoa punguzo linaloongezeka kadiri idadi ya vyombo inavyoongezeka. Hii ni sera iliyorekodiwa: akaunti za makampuni na malipo bado hayapatikani.')}</p>}>
      <p className="membership-caption">{text('Recorded policy · fleet billing not available yet', 'Sera iliyorekodiwa · malipo ya makampuni bado hayapatikani')}</p>
      <table className="fleet-table"><caption className="visually-hidden">{text('Fleet discount per vehicle by fleet size', 'Punguzo kwa kila chombo kulingana na idadi ya vyombo')}</caption>
        <thead><tr><th scope="col">{text('Fleet size', 'Idadi ya vyombo')}</th><th scope="col">{text('Discount per vehicle', 'Punguzo kwa kila chombo')}</th>
          {example && <th scope="col">{text(`Per vehicle on ${example.name}`, `Kwa kila chombo kwenye ${example.name}`)}</th>}</tr></thead>
        <tbody>{fleet.map(row => <tr key={row.min_vehicles}>
          <th scope="row">{row.max_vehicles === null ? text(`${row.min_vehicles - 1}+ vehicles`, `Vyombo ${row.min_vehicles - 1}+`) : text(`${row.min_vehicles}–${row.max_vehicles} vehicles`, `Vyombo ${row.min_vehicles}–${row.max_vehicles}`)}</th>
          <td>{row.discount_percent === null ? text('Negotiated corporate rate', 'Bei ya makubaliano ya kampuni') : `${row.discount_percent}%`}</td>
          {example && <td>{row.discount_percent === null ? '—' : money(Math.round(example.annual_price_minor * (100 - row.discount_percent) / 10000) * 100)}</td>}
        </tr>)}</tbody>
      </table>
    </Panel>}
  </div>;
}
