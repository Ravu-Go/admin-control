import { Link } from 'react-router-dom';
import { planBenefits, type FleetTier, type MembershipPlan } from '../../api/memberships';
import { FleetPricingPanel } from './FleetPricing';
import { Button, Panel, StatusBadge } from '../../design/components';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { BenefitList } from './MembershipDrafts';
import { membershipMoney, useMembershipCopy } from './MembershipsScreen';
import { Icon } from '../../design/Icon';
import { VEHICLES, VehicleCoverage, VehicleIcon, type VehicleType } from './vehicles';
import { RollingNumber } from '../../design/RollingNumber';

export type FeeView = 'annual' | 'monthly';
/** Monthly equivalent in minor units, rounded to whole shillings (annual / 12): a comparison, never an instalment. */
export const monthlyMinor = (annualMinor: number) => Math.round(annualMinor / 1200) * 100;

const TAGLINES: Record<string, [string, string]> = { BASIC: ['Start with RAVU', 'Anza na RAVU'], PRO: ['Earn more with RAVU', 'Pata zaidi na RAVU'], ELITE: ['Build your business with RAVU', 'Jenga biashara yako na RAVU'] };
const byPrice = (a: MembershipPlan, b: MembershipPlan) => a.annual_price_minor - b.annual_price_minor;

function Fee({ annualMinor, fees }: { annualMinor: number; fees: FeeView }) {
  const { text, locale } = useMembershipCopy();
  return fees === 'annual'
    ? <><p className="membership-price"><RollingNumber value={membershipMoney(annualMinor, locale)}/></p><p className="membership-caption">{text('per year', 'kwa mwaka')} · ≈ {membershipMoney(monthlyMinor(annualMinor), locale)} / {text('month', 'mwezi')}</p></>
    
    : <><p className="membership-price"><RollingNumber value={membershipMoney(monthlyMinor(annualMinor), locale)}/><span className="membership-price-unit"> / {text('month', 'mwezi')}</span></p>
      <p className="membership-caption">{text('monthly equivalent', 'kiwango cha mwezi')} · {membershipMoney(annualMinor, locale)} {text('paid yearly', 'hulipwa kwa mwaka')}</p></>;
}

const PREVIEW = 4;
function PlanCard({ plan, fees, open, onToggle, canEdit, compared = false }: { plan: MembershipPlan; fees: FeeView; open: boolean; onToggle: () => void; canEdit: boolean; compared?: boolean }) {
  const { text } = useMembershipCopy(); const benefits = planBenefits(plan.benefits); const tagline = TAGLINES[plan.code];
  return <Panel title={tagline ? plan.code : plan.name} className={`membership-plan${plan.active ? '' : ' is-retired'}`}>
    {!plan.active && <StatusBadge status="danger" label={text('Retired', 'Imestaafishwa')}/>}
    {!tagline && <p className="membership-plan-code">{plan.code}</p>}
    <Fee annualMinor={plan.annual_price_minor} fees={fees}/>
    <VehicleCoverage types={plan.vehicle_types}/>
    {tagline && <h3>{text(...tagline)}</h3>}
    {benefits.length ? <>
      <BenefitList items={compared ? benefits.slice(0, PREVIEW) : benefits}/>
      {compared && benefits.length > PREVIEW && <p className="membership-caption membership-benefit-more">{text(`+${benefits.length - PREVIEW} more · see “Compare benefits by tier” below`, `+${benefits.length - PREVIEW} zaidi · angalia “Linganisha manufaa kwa daraja” hapa chini`)}</p>}
    </> : <p className="membership-caption membership-benefit-pending">{text('Benefit matrix: business approval pending', 'Manufaa: yanasubiri idhini ya biashara')}</p>}
    <div className="membership-plan-actions"><Button kind="secondary" onClick={onToggle} aria-expanded={open}>{text('View plan', 'Angalia mpango')}</Button>{canEdit && <Link className="button secondary" to={`/memberships/drafts?plan=${encodeURIComponent(plan.code)}`} aria-label={text(`Edit ${plan.code} plan and benefits`, `Hariri mpango wa ${plan.code} na manufaa`)}>{text('Edit', 'Hariri')}</Link>}</div>
  </Panel>;
}

/** Which benefits each tier of a category includes: one row per benefit, one column per plan (cheapest first). */
function BenefitComparison({ plans, category }: { plans: MembershipPlan[]; category: string }) {
  const { text, locale } = useMembershipCopy(); const sw = locale.startsWith('sw');
  const lists = plans.map(plan => planBenefits(plan.benefits));
  // Rows follow the plan with the most benefits, then any line only a smaller plan has.
  const rows: { en: string; sw: string }[] = [];
  for (const list of [...lists].sort((a, b) => b.length - a.length)) for (const item of list) if (!rows.some(row => row.en === item.en)) rows.push(item);
  const short = (name: string) => name.startsWith(`${category} `) ? name.slice(category.length + 1) : name;
  // Folded by default so the plan cards stay the first thing staff see; one click opens the full matrix.
  return <details className="benefit-comparison-fold">
    <summary><span className="benefit-comparison-title">{text(`Compare ${category} benefits by tier`, `Linganisha manufaa ya ${category} kwa daraja`)}</span>
      <small>{text(`${rows.length} benefits · ${plans.length} tiers`, `Manufaa ${rows.length} · madaraja ${plans.length}`)}</small>
      <svg className="benefit-comparison-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg></summary>
  <div className="benefit-comparison" role="region" aria-label={text(`${category} benefits by tier`, `Manufaa ya ${category} kwa daraja`)} tabIndex={0}>
    <table>
      <caption className="visually-hidden">{text(`${category} benefits by tier`, `Manufaa ya ${category} kwa daraja`)}</caption>
      <thead><tr><th scope="col" className="row-number">#</th><th scope="col">{text('Member benefit', 'Manufaa ya mwanachama')}</th>{plans.map(plan => <th key={plan.id} scope="col">{short(plan.name)}</th>)}</tr></thead>
      <tbody>{rows.map((row, rowIndex) => <tr key={row.en}><td className="row-number">{rowIndex + 1}</td><th scope="row" lang={sw ? 'sw' : 'en'}>{sw ? row.sw : row.en}</th>
        {lists.map((list, index) => list.some(item => item.en === row.en)
          ? <td key={plans[index]!.id} className="is-included"><Icon name="check" size={16}/><span className="visually-hidden">{text('Included', 'Imejumuishwa')}</span></td>
          : <td key={plans[index]!.id} className="is-excluded"><span aria-hidden="true">—</span><span className="visually-hidden">{text('Not included', 'Haijajumuishwa')}</span></td>)}
      </tr>)}</tbody>
    </table>
  </div>
  </details>;
}

/** Plans grouped into one pricing table per vehicle category, with retired plans folded away and the fleet membership pricing. */
export function PlanCatalogue({ plans, fleet, canManage, selected, onSelect, vehicle, onVehicle, fees, onFees }: {
  plans: MembershipPlan[]; fleet: FleetTier[]; canManage: boolean; selected: string | null; onSelect: (id: string | null) => void;
  vehicle: VehicleType | 'all'; onVehicle: (vehicle: VehicleType | 'all') => void; fees: FeeView; onFees: (fees: FeeView) => void;
}) {
  const { text } = useMembershipCopy();
  const selling = plans.filter(plan => plan.active).sort(byPrice);
  const retired = plans.filter(plan => !plan.active).sort(byPrice);
  const open = selling.filter(plan => plan.vehicle_types === null);
  const categories = vehicle === 'all' ? VEHICLES : VEHICLES.filter(item => item.id === vehicle);
  const offered = vehicle === 'all' ? selling : selling.filter(plan => plan.vehicle_types === null || plan.vehicle_types.includes(vehicle));
  const name = VEHICLES.find(item => item.id === vehicle)?.name;
  const card = (plan: MembershipPlan, compared = false) => <PlanCard key={plan.id} plan={plan} fees={fees} compared={compared} open={selected === plan.id} onToggle={() => onSelect(selected === plan.id ? null : plan.id)} canEdit={canManage}/>;
  // A comparison table earns its place once two or more plans in a category list benefits.
  const compare = (group: MembershipPlan[]) => group.filter(plan => planBenefits(plan.benefits).length > 0).length >= 2;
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
        {own.length ? <>
          <div className="membership-plan-grid">{own.map(plan => card(plan, compare(own)))}</div>
          {compare(own) && <BenefitComparison plans={own} category={text(...item.name)}/>}
        </>
          : <p className="plan-category-empty">{text('No plan for these drivers yet.', 'Bado hakuna mpango kwa madereva hawa.')}{canManage && <> <Link to={`/memberships/drafts?new=1&vehicle=${item.id}`}>{text('Add a plan', 'Ongeza mpango')}</Link></>}</p>}
      </section>;
    })}
    {open.length > 0 && (vehicle === 'all' || offered.length > 0) && <section className="plan-category" aria-labelledby="plan-category-open">
      <header><div><h2 id="plan-category-open">{text('Open to every vehicle', 'Wazi kwa vyombo vyote')}</h2><p>{text('Published before vehicle coverage existed. Edit to set coverage, or retire.', 'Ilichapishwa kabla ya kuweka vyombo. Hariri kuweka vyombo, au staafisha.')}</p></div></header>
      <div className="membership-plan-grid">{open.map(plan => card(plan))}</div>
    </section>}
    {retired.length > 0 && <details className="plan-retired"><summary>{text(`Retired plans (${retired.length})`, `Mipango iliyostaafishwa (${retired.length})`)}<small>{text('No longer sold. Members keep the period they paid for.', 'Haiuzwi tena. Wanachama hubaki na kipindi walicholipia.')}</small></summary>
      <div className="membership-plan-grid">{retired.map(plan => card(plan))}</div></details>}
    {fleet.length > 0 && <FleetPricingPanel tiers={fleet}/>}
  </div>;
}
