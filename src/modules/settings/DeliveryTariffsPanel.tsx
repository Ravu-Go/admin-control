import { ActionToast } from '../../design/ActionToast';
import { useId, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createDeliveryTariff, deliveryFee, deliveryKeys, loadDeliveryTariffs, VEHICLES, withdrawDeliveryTariff, type DeliveryTariff, type DeliveryTariffs, type TariffFields } from '../../api/deliveries';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { Select } from '../../design/Select';
import { date, ProtectedPaymentAction, useCopy, useExpiry } from '../payments/PaymentsScreen';
import { vehicleLabel, type Text } from '../trips/deliveryLabels';
import './MobileAppSettings.css';
import './DeliveryTariffsPanel.css';

const AMOUNTS = ['base_tzs', 'per_km_tzs', 'per_minute_tzs', 'minimum_tzs'] as const;
type Amount = typeof AMOUNTS[number];
type Draft = Record<Amount, string> & { area_code: string; vehicle_type: DeliveryTariff['vehicle_type']; starts_at: string };
type Pending = { kind: 'create'; values: TariffFields } | { kind: 'withdraw'; tariff: DeliveryTariff };
const LIMITS: Record<Amount, [number, number]> = { base_tzs: [0, 1_000_000], per_km_tzs: [0, 100_000], per_minute_tzs: [0, 100_000], minimum_tzs: [1, 1_000_000] };
/** Trips shown as examples: distance in metres and time in seconds. */
const SAMPLES = [[2000, 480], [5000, 1080], [10000, 1980]] as const;
const tzs = (value: number, locale: string) => `TZS ${value.toLocaleString(locale)}`;
const emptyDraft = (area: string): Draft => ({ area_code: area, vehicle_type: 'motorcycle', base_tzs: '', per_km_tzs: '', per_minute_tzs: '0', minimum_tzs: '', starts_at: '' });
const draftFrom = (tariff: DeliveryTariff): Draft => ({ area_code: tariff.area_code, vehicle_type: tariff.vehicle_type, base_tzs: String(tariff.base_tzs), per_km_tzs: String(tariff.per_km_tzs), per_minute_tzs: String(tariff.per_minute_tzs), minimum_tzs: String(tariff.minimum_tzs), starts_at: '' });
const inRange = (key: Amount, value: string) => /^\d{1,7}$/.test(value) && Number(value) >= LIMITS[key][0] && Number(value) <= LIMITS[key][1];
const amountsOf = (draft: Draft) => AMOUNTS.every(key => inRange(key, draft[key])) ? { base_tzs: Number(draft.base_tzs), per_km_tzs: Number(draft.per_km_tzs), per_minute_tzs: Number(draft.per_minute_tzs), minimum_tzs: Number(draft.minimum_tzs) } : null;
const hasPassed = (iso: string) => Date.parse(iso) <= Date.now();

function TariffForm({ initial, areas, text, locale, onCancel, onSave }: { initial: Draft; areas: DeliveryTariffs['areas']; text: Text; locale: string; onCancel: () => void; onSave: (values: TariffFields) => void }) {
  const id = useId(); const [draft, setDraft] = useState(initial); const [touched, setTouched] = useState(false); const [pastStart, setPastStart] = useState(false);
  const set = (key: keyof Draft, value: string) => setDraft(old => ({ ...old, [key]: value }));
  const labels: Record<Amount, string> = { base_tzs: text('Starting price (TZS)', 'Bei ya kuanzia (TZS)'), per_km_tzs: text('Per kilometre (TZS)', 'Kwa kilomita (TZS)'), per_minute_tzs: text('Per minute (TZS)', 'Kwa dakika (TZS)'), minimum_tzs: text('Lowest fee (TZS)', 'Ada ya chini kabisa (TZS)') };
  const amounts = amountsOf(draft);
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    // Times are East Africa Time (UTC+3, no daylight saving).
    const start = draft.starts_at ? `${draft.starts_at}:00+03:00` : null; const past = start !== null && hasPassed(start); setPastStart(past);
    if (amounts && draft.area_code && !past) onSave({ area_code: draft.area_code, vehicle_type: draft.vehicle_type, ...amounts, effective_at: start });
  };
  return <form className="mobile-form mobile-editor" noValidate onSubmit={submit} aria-label={text('New delivery price', 'Bei mpya ya usafirishaji')}>
    <h3>{text('New delivery price', 'Bei mpya ya usafirishaji')}</h3>
    <div className="mobile-grid">
      <div className="mobile-field"><label htmlFor={`${id}-area`}>{text('Area', 'Eneo')}</label><Select id={`${id}-area`} value={draft.area_code} onChange={event => set('area_code', event.target.value)}>{areas.map(area => <option key={area.code} value={area.code}>{text(area.name.en, area.name.sw)}</option>)}</Select></div>
      <div className="mobile-field"><label htmlFor={`${id}-vehicle`}>{text('Vehicle', 'Chombo')}</label><Select id={`${id}-vehicle`} value={draft.vehicle_type} onChange={event => set('vehicle_type', event.target.value)}>{VEHICLES.map(value => <option key={value} value={value}>{vehicleLabel(value, text)}</option>)}</Select></div>
      {AMOUNTS.map(key => { const invalid = touched && !inRange(key, draft[key]); return <div className="mobile-field" key={key}><label htmlFor={`${id}-${key}`}>{labels[key]}</label>
        <input id={`${id}-${key}`} inputMode="numeric" autoComplete="off" maxLength={7} value={draft[key]} onChange={event => set(key, event.target.value.trim())} aria-invalid={invalid} aria-describedby={invalid ? `${id}-${key}-error` : undefined}/>
        {invalid && <p className="field-error" id={`${id}-${key}-error`} role="alert">{text(`Enter a whole number from ${LIMITS[key][0]} to ${LIMITS[key][1].toLocaleString(locale)}.`, `Weka namba kamili kati ya ${LIMITS[key][0]} na ${LIMITS[key][1].toLocaleString(locale)}.`)}</p>}</div>; })}
      <div className="mobile-field"><label htmlFor={`${id}-start`}>{text('Starts (EAT, optional)', 'Inaanza (EAT, hiari)')}</label><input id={`${id}-start`} type="datetime-local" value={draft.starts_at} onChange={event => { set('starts_at', event.target.value); setPastStart(false); }} aria-invalid={pastStart} aria-describedby={`${id}-start-help`}/>
        <p className={pastStart ? 'field-error' : 'mobile-hint'} id={`${id}-start-help`} role={pastStart ? 'alert' : undefined}>{pastStart ? text('Choose a time that has not passed.', 'Chagua muda ambao haujapita.') : text('Leave empty to start now.', 'Acha wazi ili ianze sasa.')}</p></div>
    </div>
    <div className="tariff-sample" role="status"><strong>{text('What a client would pay', 'Mteja atalipa kiasi gani')}</strong>
      {amounts ? <ul>{SAMPLES.map(([meters, seconds]) => <li key={meters}><span>{meters / 1000} km · {seconds / 60} {text('min', 'dak')}</span><strong>{tzs(deliveryFee(amounts, meters, seconds), locale)}</strong></li>)}</ul> : <p>{text('Fill in the four prices to see examples.', 'Jaza bei nne uone mifano.')}</p>}</div>
    <div className="mobile-actions"><Button type="submit">{text('Save price…', 'Hifadhi bei…')}</Button><Button kind="secondary" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button></div>
  </form>;
}

/** What clients pay a RAVU driver to bring a partner order, per area and vehicle. Without a price, checkout offers no RAVU driver fee. */
export function DeliveryTariffsPanel() {
  const { text, locale } = useCopy(); const { session } = useStaffSession(); const client = useQueryClient();
  const result = useQuery({ queryKey: deliveryKeys.tariffs, queryFn: ({ signal }) => loadDeliveryTariffs(signal), retry: false }); useExpiry(result.error);
  const [editing, setEditing] = useState<Draft | null>(null); const [pending, setPending] = useState<Pending | null>(null); const [notice, setNotice] = useState('');
  const canManage = !!session?.permissions.includes('settings.manage');
  const title = text('Delivery prices', 'Bei za usafirishaji');
  if (!result.data) return <Panel title={title}>{result.isError ? <><p role="alert">{text('Delivery prices could not be loaded.', 'Bei za usafirishaji hazijapakiwa.')}</p><Button kind="secondary" onClick={() => void result.refetch()}>{text('Retry', 'Jaribu tena')}</Button></> : <p role="status">{text('Loading prices…', 'Inapakia bei…')}</p>}</Panel>;
  const { tariffs, areas } = result.data;
  const areaName = (code: string) => { const area = areas.find(value => value.code === code); return area ? text(area.name.en, area.name.sw) : code; };
  const badges = { in_force: ['success', text('In use', 'Inatumika')], scheduled: ['pending', text('Scheduled', 'Imepangwa')], replaced: ['neutral', text('Replaced', 'Imebadilishwa')], withdrawn: ['neutral', text('Withdrawn', 'Imeondolewa')] } as const;
  const active = tariffs.filter(tariff => tariff.status === 'in_force' || tariff.status === 'scheduled'); const past = tariffs.filter(tariff => !active.includes(tariff));
  const unpriced = areas.filter(area => !tariffs.some(tariff => tariff.area_code === area.code && tariff.status === 'in_force'));
  const live = pending?.kind === 'withdraw' ? tariffs.find(tariff => tariff.id === pending.tariff.id) : undefined;
  const row = (tariff: DeliveryTariff) => <li key={tariff.id} className="mobile-item"><div className="mobile-item-main">
    <div className="mobile-item-title"><strong>{areaName(tariff.area_code)} · {vehicleLabel(tariff.vehicle_type, text)}</strong><StatusBadge status={badges[tariff.status][0]} label={badges[tariff.status][1]}/></div>
    <p>{tzs(tariff.base_tzs, locale)} + {tzs(tariff.per_km_tzs, locale)}/km + {tzs(tariff.per_minute_tzs, locale)}/{text('min', 'dak')} · {text('at least', 'angalau')} {tzs(tariff.minimum_tzs, locale)}</p>
    <p className="mobile-meta">{text('From', 'Kuanzia')} {date(tariff.effective_at, locale)} · {text('5 km in 18 min', 'km 5 kwa dak 18')}: {tzs(deliveryFee(tariff, 5000, 1080), locale)}</p></div>
    {canManage && active.includes(tariff) && <div className="mobile-item-actions"><Button kind="ghost" onClick={() => { setNotice(''); setEditing(draftFrom(tariff)); }}>{text('Change price', 'Badilisha bei')}</Button><Button kind="ghost" className="mobile-remove" onClick={() => { setNotice(''); setPending({ kind: 'withdraw', tariff }); }}>{text('Withdraw…', 'Ondoa…')}</Button></div>}
  </li>;
  return <div className="mobile-app-settings delivery-tariffs">
    {notice && <ActionToast message={notice}/>}
    <Panel title={title} info={text('The fee is the starting price plus distance and time, never below the lowest fee, rounded up to the next TZS 100. When an area has a price for both vehicles, motorcycles are used. A new price never changes an order already placed.', 'Ada ni bei ya kuanzia pamoja na umbali na muda, haishuki chini ya ada ya chini, na hupandishwa hadi TZS 100 inayofuata. Eneo likiwa na bei za vyombo vyote viwili, pikipiki hutumika. Bei mpya haibadilishi oda iliyokwishawekwa.')} className="mobile-panel">
      <div className="mobile-heading-row"><p className="mobile-lead">{text('What clients pay a RAVU driver for bringing a partner order. The driver keeps all of it.', 'Kiasi ambacho wateja humlipa dereva wa RAVU kwa kuleta oda ya mshirika. Dereva hubaki nacho chote.')}</p>
        {canManage && !editing && !!areas.length && <Button kind="secondary" icon="add" onClick={() => { setNotice(''); setEditing(emptyDraft((unpriced[0] ?? areas[0])?.code ?? '')); }}>{text('New price', 'Bei mpya')}</Button>}</div>
      {!!unpriced.length && <p className="tariff-missing">{text('No price yet, so no RAVU driver delivery', 'Hakuna bei bado, kwa hiyo hakuna usafirishaji wa dereva wa RAVU')}: <strong>{unpriced.map(area => text(area.name.en, area.name.sw)).join(', ')}</strong></p>}
      {editing && <TariffForm key={`${editing.area_code}-${editing.vehicle_type}-${editing.base_tzs}`} initial={editing} areas={areas} text={text} locale={locale} onCancel={() => setEditing(null)} onSave={values => setPending({ kind: 'create', values })}/>}
      {active.length ? <ul className="mobile-list" aria-label={text('Current prices', 'Bei za sasa')}>{active.map(row)}</ul> : !editing && <p className="mobile-empty">{text('No delivery price is in use.', 'Hakuna bei ya usafirishaji inayotumika.')}</p>}
      {!!past.length && <details className="tariff-history"><summary>{text('Earlier prices', 'Bei za awali')} ({past.length})</summary><ul className="mobile-list">{past.map(row)}</ul></details>}
      {!canManage && <p className="mobile-hint">{text('View only. Changing prices needs the settings.manage permission.', 'Kusoma tu. Kubadilisha bei kunahitaji ruhusa ya settings.manage.')}</p>}
    </Panel>
    {pending && <ProtectedPaymentAction key={pending.kind === 'withdraw' ? pending.tariff.id : JSON.stringify(pending.values)} title={pending.kind === 'create' ? text('Save delivery price', 'Hifadhi bei ya usafirishaji') : text('Withdraw delivery price', 'Ondoa bei ya usafirishaji')} action="settings.manage" contextKey={JSON.stringify(pending)}
      version={pending.kind === 'withdraw' ? pending.tariff.version : 1} currentVersion={pending.kind === 'withdraw' ? live?.version ?? 0 : 1} valid={canManage && !result.isError} onCancel={() => setPending(null)}
      execute={async command => {
        const next = pending.kind === 'create' ? await createDeliveryTariff(pending.values, command.reason, command.idempotencyKey) : await withdrawDeliveryTariff(pending.tariff.id, { version: command.version, reason: command.reason }, command.idempotencyKey);
        await client.cancelQueries({ queryKey: deliveryKeys.tariffs }); client.setQueryData(deliveryKeys.tariffs, next);
        setNotice(pending.kind === 'create' ? text('Delivery price saved.', 'Bei ya usafirishaji imehifadhiwa.') : text('Delivery price withdrawn.', 'Bei ya usafirishaji imeondolewa.')); setPending(null); setEditing(null);
      }}/>}
  </div>;
}
