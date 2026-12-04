import type { components } from '../../api/generated/admin';
import { useMembershipCopy } from './MembershipsScreen';

export type VehicleType = components['schemas']['VehicleType'];

/** Membership categories in display order. Taxi is `car`; private cars are owner-driven and not for hire (memberships only). */
export const VEHICLES: { id: VehicleType; name: [string, string]; hint: [string, string] }[] = [
  { id: 'motorcycle', name: ['Boda boda', 'Bodaboda'], hint: ['Motorcycle taxi', 'Pikipiki ya abiria'] },
  { id: 'tuktuk', name: ['Bajaji', 'Bajaji'], hint: ['Three-wheeler', 'Magurudumu matatu'] },
  { id: 'car', name: ['Taxi', 'Teksi'], hint: ['Cars for hire', 'Magari ya kukodi'] },
  { id: 'private_car', name: ['Private car', 'Gari binafsi'], hint: ['Owner-driven, not for hire', 'Huendeshwa na mmiliki, si la kukodi'] },
];

/** Mirrors the API's generator (PlanProposals::generateCode) so editors see the code before saving; the API's code is final. */
const CODE_PREFIX: Record<VehicleType, string> = { motorcycle: 'BB', tuktuk: 'BJ', car: 'TX', private_car: 'PC' };
const CATEGORY_WORDS = new Set(['boda', 'bodaboda', 'bodabodas', 'motorcycle', 'bajaji', 'bajaj', 'tuktuk', 'taxi', 'taxis', 'private', 'car', 'cars', 'plan', 'membership']);
export function planCodePreview(name: string, vehicles: VehicleType[], now = new Date()): string | null {
  if (!name.trim() || !vehicles.length) return null;
  const prefix = vehicles.length === 1 ? CODE_PREFIX[vehicles[0]!] : 'MV';
  const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(word => word && !CATEGORY_WORDS.has(word));
  const year = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Dar_es_Salaam', year: '2-digit' }).format(now);
  return `${prefix}${words.slice(0, 3).map(word => word[0]!.toUpperCase()).join('') || 'P'}-${year}`;
}

/** Side-view line icons, one stroke weight, drawn for this console. */
export function VehicleIcon({ type, size = 20 }: { type: VehicleType; size?: number }) {
  const paths = {
    motorcycle: <><circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M5.5 16.5 9 10h5l4.5 6.5M9 10 7.5 7H5.5M14 10l1.5-3h2.5"/></>,
    tuktuk: <><circle cx="6.5" cy="17.5" r="2"/><circle cx="18" cy="17.5" r="2"/><path d="M4.5 17.5H3V10a4 4 0 0 1 4-4h6.5l4 5.5H21v6h-1M8.5 17.5H16M3 11.5h14.5M10.5 6v5.5"/></>,
    car: <><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 17H3v-4l2-5h12l3 5h1v4h-2M9 17h6M4 13h16M11 8v5M9.5 8V5.5h4V8"/></>,
    private_car: <><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 17H3v-4l2-5h12l3 5h1v4h-2M9 17h6M4 13h16M11 8v5"/></>,
  };
  return <svg className="vehicle-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[type]}</svg>;
}

/** The categories a plan covers; plans published before coverage existed are open to every vehicle. */
export function VehicleCoverage({ types }: { types: readonly VehicleType[] | null }) {
  const { text } = useMembershipCopy();
  if (types === null) return <p className="vehicle-coverage is-open"><span>{text('All vehicles', 'Vyombo vyote')}</span><small>{text('Coverage not set yet', 'Bado haijawekwa')}</small></p>;
  return <ul className="vehicle-coverage" aria-label={text('Vehicles covered', 'Vyombo vinavyohusika')}>
    {VEHICLES.filter(vehicle => types.includes(vehicle.id)).map(vehicle => <li key={vehicle.id}><VehicleIcon type={vehicle.id} size={18}/>{text(...vehicle.name)}</li>)}
  </ul>;
}

/** Whether a plan is offered to drivers of this vehicle category. */
export const covers = (types: readonly VehicleType[] | null, vehicle: VehicleType) => types === null || types.includes(vehicle);
