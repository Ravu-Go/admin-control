import { useId, useState } from 'react';
import type { FleetTier } from '../../api/memberships';
import { Panel } from '../../design/components';
import { membershipMoney, useMembershipCopy } from './MembershipsScreen';

type Code = FleetTier['code'];
/** Tier names stay in English in both languages, like the individual Entry / Professional / Premium. */
export const FLEET_TIER_NAMES: Record<Code, string> = { ENTRY: 'Fleet Entry', PROFESSIONAL: 'Fleet Professional', PREMIUM: 'Fleet Premium', ENTERPRISE: 'Enterprise' };
const SUITED: Record<Code, [string, string]> = { ENTRY: ['Small owner', 'Mmiliki mdogo'], PROFESSIONAL: ['Growing operator', 'Mwendeshaji anayekua'], PREMIUM: ['Professional fleet', 'Kampuni ya kitaalamu'], ENTERPRISE: ['Large fleet or company', 'Kampuni kubwa'] };

export function fleetSize(tier: Pick<FleetTier, 'min_vehicles' | 'max_vehicles'>, text: (en: string, sw: string) => string) {
  return tier.max_vehicles === null ? text(`${tier.min_vehicles}+ vehicles`, `Vyombo ${tier.min_vehicles}+`) : text(`${tier.min_vehicles}–${tier.max_vehicles} vehicles`, `Vyombo ${tier.min_vehicles}–${tier.max_vehicles}`);
}

/** Fleet membership = account fee + a fee per active vehicle; the calculator shows what a fleet of a given size pays. */
export function FleetPricingPanel({ tiers }: { tiers: FleetTier[] }) {
  const { text, locale } = useMembershipCopy(); const sw = locale.startsWith('sw');
  const inputId = useId();
  const [count, setCount] = useState('10');
  const vehicles = /^\d{1,4}$/.test(count) ? Number(count) : null;
  const tier = vehicles === null ? undefined : tiers.find(item => vehicles >= item.min_vehicles && (item.max_vehicles === null || vehicles <= item.max_vehicles));
  const money = (minor: number) => membershipMoney(minor, locale);
  const [open, setOpen] = useState<Code | null>(null);
  return <Panel title={text('Fleet membership', 'Uanachama wa makampuni ya magari')} className="fleet-pricing"
    info={<p>{text('Fleet membership is an annual fleet account fee plus a membership for every active vehicle. The tier follows the number of active vehicles. Each vehicle keeps its own RAVU identity.', 'Uanachama wa kampuni ni ada ya mwaka ya akaunti pamoja na uanachama kwa kila chombo kinachotumika. Daraja hufuata idadi ya vyombo vinavyotumika. Kila chombo kina utambulisho wake wa RAVU.')}</p>}>
    <p className="membership-caption">{text('Account fee + (active vehicles × vehicle membership), per year. Payment is recorded on each fleet’s page.', 'Ada ya akaunti + (vyombo vinavyotumika × uanachama wa chombo), kwa mwaka. Malipo hurekodiwa kwenye ukurasa wa kila kampuni.')}</p>
    <div className="fleet-table-scroll" role="region" aria-label={text('Fleet tiers and annual fees', 'Madaraja ya makampuni na ada za mwaka')} tabIndex={0}><table className="fleet-table"><caption className="visually-hidden">{text('Fleet tiers and annual fees', 'Madaraja ya makampuni na ada za mwaka')}</caption>
      <thead><tr><th scope="col" className="row-number">#</th><th scope="col">{text('Fleet tier', 'Daraja')}</th><th scope="col">{text('Fleet size', 'Idadi ya vyombo')}</th><th scope="col">{text('Account fee', 'Ada ya akaunti')}</th><th scope="col">{text('Per vehicle', 'Kwa kila chombo')}</th><th scope="col">{text('Best suited for', 'Inafaa kwa')}</th></tr></thead>
      <tbody>{tiers.map((item, index) => <tr key={item.code} className={tier?.code === item.code ? 'is-current' : undefined}>
        <td className="row-number">{index + 1}</td><th scope="row">{FLEET_TIER_NAMES[item.code]}</th><td>{fleetSize(item, text)}</td>
        <td>{item.account_fee_minor === null ? text('Negotiated', 'Kwa makubaliano') : money(item.account_fee_minor)}</td>
        <td>{item.vehicle_fee_minor === null ? text('Negotiated', 'Kwa makubaliano') : money(item.vehicle_fee_minor)}</td><td>{text(...SUITED[item.code])}</td></tr>)}</tbody>
    </table></div>
    <div className="fleet-calculator">
      <label htmlFor={inputId}>{text('Active vehicles', 'Vyombo vinavyotumika')}</label>
      <input id={inputId} inputMode="numeric" value={count} maxLength={4} onChange={event => setCount(event.target.value.replace(/\D/g, ''))} aria-describedby={`${inputId}-result`}/>
      <output id={`${inputId}-result`} htmlFor={inputId} aria-live="polite">{vehicles === null ? text('Enter a number of vehicles.', 'Weka idadi ya vyombo.')
        : !tier ? text('A fleet needs at least 2 vehicles; one vehicle takes an individual plan.', 'Kampuni inahitaji angalau vyombo 2; chombo kimoja huchukua mpango binafsi.')
        : tier.account_fee_minor === null || tier.vehicle_fee_minor === null ? text(`${FLEET_TIER_NAMES[tier.code]}: fees are negotiated for each company.`, `${FLEET_TIER_NAMES[tier.code]}: ada hukubaliwa kwa kila kampuni.`)
        : <><strong>{FLEET_TIER_NAMES[tier.code]} · {money(tier.account_fee_minor + vehicles * tier.vehicle_fee_minor)} {text('a year', 'kwa mwaka')}</strong>
          <span>{money(tier.account_fee_minor)} + {vehicles} × {money(tier.vehicle_fee_minor)}</span></>}</output>
    </div>
    <div className="fleet-benefits">{tiers.map(item => <details key={item.code} open={open === item.code} onToggle={event => { if ((event.target as HTMLDetailsElement).open) setOpen(item.code); else if (open === item.code) setOpen(null); }}>
      <summary>{text(`What ${FLEET_TIER_NAMES[item.code]} includes`, `${FLEET_TIER_NAMES[item.code]} inajumuisha nini`)} <small>{text(`${item.benefits.length} benefits`, `Manufaa ${item.benefits.length}`)}</small></summary>
      <ul>{item.benefits.map(line => <li key={line.en} lang={sw ? 'sw' : 'en'}>{sw ? line.sw : line.en}</li>)}</ul>
    </details>)}</div>
  </Panel>;
}
