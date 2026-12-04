import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { actOnProposal, loadPlans, loadProposals, membershipKeys, planBenefits, saveProposal, type BenefitItem, type MembershipPlan, type Proposal, type ProposalFields, type ProposalAction } from '../../api/memberships';
import { Icon } from '../../design/Icon';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, Panel, ConfirmDialog, StatusBadge, type ConfirmedCommand } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { Pager } from '../administration/ListToolbar';
import { MembershipFailure, membershipMoney, useMembershipCopy, useMembershipExpiry } from './MembershipsScreen';
import { VEHICLES, VehicleCoverage, VehicleIcon, type VehicleType } from './vehicles';

/** plan is null when the proposal adds a plan that is not published yet. */
type Editor = { plan: MembershipPlan | null; draft: Proposal | null };
type Action = { record: Proposal; action: ProposalAction; decision: 'approve' | 'reject' };
export function MembershipDrafts() {
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession(); const cache = useQueryClient(); const [page, setPage] = useState(1);
  const plans = useQuery({ queryKey: membershipKeys.plans, queryFn: ({ signal }) => loadPlans(signal), retry: false });
  const proposals = useQuery({ queryKey: membershipKeys.proposals(page), queryFn: ({ signal }) => loadProposals(page, signal), retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(plans.error ?? proposals.error);
  const [chosen, setEditor] = useState<Editor | null>(null); const [params, setParams] = useSearchParams(); const [action, setAction] = useState<Action | null>(null); const [notice, setNotice] = useState('');
  const canManage = !!session?.permissions.includes('plans.manage'); const canApprove = !!session?.permissions.includes('plans.approve');
  const current = (record: Proposal) => proposals.isError ? -1 : proposals.data?.data.find(item => item.id === record.id)?.version ?? -1;
  const close = () => { setEditor(null); if (params.has('new') || params.has('plan')) setParams({}, { replace: true }); };
  const saved = async () => { close(); setAction(null); setNotice(session?.is_super_admin ? text('Proposal recorded. Your owner approval is audited when you submit or publish.','Pendekezo limerekodiwa. Idhini yako inarekodiwa unapowasilisha au kuchapisha.') : text('Proposal recorded. Published terms change only after independent review and explicit publication.', 'Pendekezo limerekodiwa. Masharti hubadilika baada ya ukaguzi huru na uchapishaji wa wazi.')); await cache.invalidateQueries({ queryKey: membershipKeys.all }); };
  const linked = !chosen && canManage && plans.data ? params.get('new') === '1' ? { plan: null, draft: null } : (() => { const plan = plans.data.data.find(item => item.code === params.get('plan')); return plan ? { plan, draft: null } : null; })() : null;
  const editor = chosen ?? linked;
  const statusLabels = { draft: text('Draft', 'Rasimu'), pending: text('Awaiting independent review', 'Inasubiri ukaguzi huru'), approved: text('Approved · not published', 'Imeidhinishwa · haijachapishwa'), rejected: text('Rejected', 'Imekataliwa'), published: text('Published', 'Imechapishwa') };
  return <div className="memberships-screen"><PageHeader title={text('Membership plan proposals', 'Mapendekezo ya mipango ya uanachama')} above={<Breadcrumbs items={[{ label: text('Memberships', 'Uanachama'), to: '/memberships' }, { label: text('Plan proposals', 'Mapendekezo ya mipango') }]}/>} subtitle={text('Draft → independent approval → explicit publication · Annual billing only', 'Rasimu → idhini huru → uchapishaji wa wazi · Malipo ya mwaka pekee')}/>
    <p className="membership-caption">{text('A proposer cannot approve their own terms. Review and publication each require password verification. Existing paid periods are retained.', 'Mpendekezaji hawezi kuidhinisha masharti yake. Ukaguzi na uchapishaji kila moja huhitaji uthibitisho wa nenosiri. Vipindi vilivyolipiwa huhifadhiwa.')}</p>
    {notice && <p role="status">{notice}</p>}
    {plans.isPending || proposals.isPending ? <LoadingState previousTimestamp={null}/> : plans.isError || proposals.isError ? <MembershipFailure retry={() => { void plans.refetch(); void proposals.refetch(); }}/> : <>
      {canManage && <Panel title={text('Start a plan proposal', 'Anza pendekezo la mpango')}><div className="membership-editor-actions"><Button onClick={() => { setNotice(''); setEditor({ plan: null, draft: null }); }}>{text('New plan', 'Mpango mpya')}</Button>{plans.data.data.map(plan => <Button kind="secondary" key={plan.id} onClick={() => { setNotice(''); setEditor({ plan, draft: null }); }}>{text(`Draft ${plan.code}`, `Rasimu ya ${plan.code}`)}</Button>)}</div></Panel>}
      {editor && <ProposalEditor key={editor.draft?.id ?? editor.plan?.id ?? 'new'} editor={editor} presetVehicle={!chosen && editor.plan === null ? VEHICLES.find(item => item.id === params.get('vehicle'))?.id : undefined} currentVersion={editor.draft ? current(editor.draft) : editor.plan?.version ?? 1} busy={proposals.isFetching} onClose={close} onSaved={saved}/>}
      <Panel title={text('Saved proposals', 'Mapendekezo yaliyohifadhiwa')}>
        {!proposals.data.data.length && <p>{text('No console plan proposals have been recorded.', 'Hakuna mapendekezo ya mpango yaliyorekodiwa kwenye kituo.')}</p>}
        {proposals.data.data.map(record => <article key={record.id} className="membership-proposal"><h3>{record.code}{record.name ? ` · ${record.name}` : ''} · #{record.id} · {membershipMoney(record.annual_price_minor, locale)} / {text('year', 'mwaka')}</h3><div className="membership-badges">{record.active === false && <StatusBadge status="danger" label={text('Retires plan', 'Inastaafisha mpango')}/>}{record.is_new && <StatusBadge status="neutral" label={text('New plan', 'Mpango mpya')}/>}<StatusBadge status={record.status === 'published' ? 'success' : record.status === 'rejected' ? 'danger' : 'pending'} label={statusLabels[record.status]}/></div><p>{text('Proposer', 'Mpendekezaji')} #{record.requested_by} · {text('Version', 'Toleo')} {record.version}</p><p>{record.grace_days === null ? text('Grace period not proposed', 'Muda wa nyongeza haujapendekezwa') : text(`Proposed grace: ${record.grace_days} days`, `Nyongeza iliyopendekezwa: siku ${record.grace_days}`)}</p><VehicleCoverage types={record.vehicle_types}/>{record.benefits ? <BenefitList items={record.benefits.items} bilingual/> : <p>{text('Tier benefits not proposed', 'Manufaa ya daraja hayajapendekezwa')}</p>}<div className="membership-editor-actions">
          {record.status === 'draft' && record.requested_by === session?.staff_id && canManage && <><Button kind="secondary" disabled={proposals.isFetching} onClick={() => { setEditor({ plan: plans.data.data.find(item => item.code === record.code) ?? null, draft: record }); }}>{text('Edit draft', 'Hariri rasimu')}</Button><Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'submit', decision: 'approve' })}>{text('Submit for review', 'Wasilisha kwa ukaguzi')}</Button></>}
          {record.status === 'pending' && (record.requested_by !== session?.staff_id || session?.is_super_admin) && canApprove && <><Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'approve' })}>{text('Approve proposal', 'Idhinisha pendekezo')}</Button><Button kind="secondary" disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'reject' })}>{text('Reject proposal', 'Kataa pendekezo')}</Button></>}
          {record.status === 'pending' && record.requested_by === session?.staff_id && !session?.is_super_admin && <p>{text('A different administrator must review your proposal.', 'Msimamizi mwingine lazima akague pendekezo lako.')}</p>}
          {(record.status === 'approved' || session?.is_super_admin && canApprove && ['draft', 'pending'].includes(record.status)) && canManage && <Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'publish', decision: 'approve' })}>{text('Publish approved terms', 'Chapisha masharti yaliyoidhinishwa')}</Button>}
        </div></article>)}
        <Pager page={page} last={proposals.data.meta.pagination.last_page} onPage={value => { setEditor(null); setAction(null); setPage(value); }} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>
      </Panel>
    </>}
    {action && <ProposalActionDialog key={`${action.record.id}:${action.action}:${action.decision}`} selection={action} currentVersion={current(action.record)} busy={proposals.isFetching} onClose={() => setAction(null)} onSaved={saved}/>}
  </div>;
}

/** A plan's benefits as a checklist; bilingual shows the Swahili line under each English one. */
export function BenefitList({ items, bilingual = false }: { items: BenefitItem[]; bilingual?: boolean }) {
  const { locale } = useMembershipCopy(); const sw = locale.startsWith('sw');
  return <ul className="membership-benefits">{items.map((item, index) => <li key={index}><Icon name="check" size={16}/><span>{bilingual ? <><span lang="en">{item.en}</span><small lang="sw">{item.sw}</small></> : <span lang={sw ? 'sw' : 'en'}>{sw ? item.sw : item.en}</span>}</span></li>)}</ul>;
}

const MAX_BENEFITS = 20;
type Row = BenefitItem & { key: number };
/** Stable React keys for benefit rows; the counter only needs to be unique within the page. */
let rowKey = 0;
const row = (item: BenefitItem): Row => ({ ...item, key: rowKey++ });
function ProposalEditor({ editor, presetVehicle, currentVersion, busy, onClose, onSaved }: { editor: Editor; presetVehicle?: VehicleType | undefined; currentVersion: number; busy: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const { text } = useMembershipCopy(); const { session } = useStaffSession(); const { plan, draft } = editor; const isNew = draft ? draft.is_new : plan === null;
  const [code, setCode] = useState(draft?.code ?? plan?.code ?? ''); const [name, setName] = useState(draft?.name ?? plan?.name ?? '');
  const [amount, setAmount] = useState(draft ? String(draft.annual_price_minor / 100) : plan ? String(plan.annual_price_minor / 100) : '');
  const [grace, setGrace] = useState(draft ? draft.grace_days === null ? '' : String(draft.grace_days) : plan?.grace_days === null || !plan ? '' : String(plan.grace_days));
  // A plan open to every vehicle today starts with all three ticked, so saving without changes keeps today's behaviour.
  // A new plan is priced for a category, so nothing is ticked unless the page came from that category's "Add a plan".
  const [vehicles, setVehicles] = useState<VehicleType[]>(() => draft?.vehicle_types ?? plan?.vehicle_types ?? (plan ? VEHICLES.map(item => item.id) : presetVehicle ? [presetVehicle] : []));
  const [onSale, setOnSale] = useState<boolean>(() => draft?.active ?? plan?.active ?? true);
  const [vehicleError, setVehicleError] = useState(false);
  const openToAll = !draft && plan !== null && plan.vehicle_types === null;
  const [rows, setRows] = useState<Row[]>(() => { const base = draft ? draft.benefits?.items ?? [] : planBenefits(plan?.benefits ?? null); return (base.length ? base : [{ en: '', sw: '' }]).map(row); });
  const [preview, setPreview] = useState<ProposalFields | null>(null); const [error, setError] = useState(false);
  const update = (key: number, field: 'en' | 'sw', value: string) => setRows(current => current.map(item => item.key === key ? { ...item, [field]: value } : item));
  const title = isNew ? `${text('New plan', 'Mpango mpya')}${code ? ` · ${code}` : ''}` : `${text('Draft', 'Rasimu')} · ${plan?.code ?? draft?.code ?? ''}`;
  return <Panel title={title} className="membership-editor"><form noValidate onSubmit={event => {
    event.preventDefault(); const price = Number(amount); const days = grace === '' ? null : Number(grace);
    const filled = rows.filter(item => item.en.trim() || item.sw.trim()).map(item => ({ en: item.en.trim(), sw: item.sw.trim() }));
    const noVehicle = vehicles.length === 0; setVehicleError(noVehicle);
    const fieldsInvalid = !/^[A-Z][A-Z0-9_]{1,19}$/.test(code) || (isNew && (name.trim().length < 2 || name.trim().length > 80)) || !/^\d+$/.test(amount) || !Number.isSafeInteger(price) || price < 1 || price > 100000000
      || (grace !== '' && (!/^\d+$/.test(grace) || days === null || days > 365)) || filled.length > MAX_BENEFITS || filled.some(item => !item.en || !item.sw || item.en.length > 200 || item.sw.length > 200);
    if (fieldsInvalid || noVehicle) { setError(fieldsInvalid); return; }
    setError(false); setPreview({ code, name: isNew ? name.trim() : undefined, annual_price_minor: price * 100, grace_days: days, vehicle_types: VEHICLES.map(item => item.id).filter(id => vehicles.includes(id)), active: isNew ? undefined : onSale, benefits: filled.length ? { items: filled } : null });
  }}>
    {isNew && <div className="membership-editor-pair"><div className="membership-field"><label>{text('Plan code', 'Msimbo wa mpango')}<input value={code} disabled={!!draft} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} maxLength={20} autoCapitalize="characters" spellCheck={false} aria-describedby="plan-code-hint"/></label><small id="plan-code-hint">{text('2–20 capital letters, digits or _ · e.g. FLEET', 'Herufi kubwa, tarakimu au _ 2–20 · mf. FLEET')}</small></div><label>{text('Plan name', 'Jina la mpango')}<input value={name} onChange={event => setName(event.target.value)} maxLength={80}/></label></div>}
    <div className="membership-editor-pair"><label>{text('Annual price (TZS)', 'Bei ya mwaka (TZS)')}<input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)} required maxLength={9}/></label><label>{text('Grace days (blank = unapproved)', 'Siku za nyongeza (wazi = haijaidhinishwa)')}<input inputMode="numeric" value={grace} onChange={event => setGrace(event.target.value)} maxLength={3}/></label></div>
    <fieldset className="vehicle-picker" aria-describedby={vehicleError ? 'vehicle-picker-error' : undefined}><legend>{text('Vehicles this plan covers', 'Vyombo vinavyohusika na mpango huu')}</legend>
      <p className="membership-caption">{text('Choose one or more. Drivers only see, buy and renew plans that cover their vehicle.', 'Chagua kimoja au zaidi. Madereva huona, hununua na kuhuisha mipango inayohusu chombo chao pekee.')}</p>
      <div className="vehicle-options">{VEHICLES.map(item => <label key={item.id} className="vehicle-option"><input type="checkbox" checked={vehicles.includes(item.id)} onChange={event => { setVehicleError(false); setVehicles(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id)); }}/>
        <VehicleIcon type={item.id} size={28}/><span><strong>{text(...item.name)}</strong><small>{text(...item.hint)}</small></span></label>)}</div>
      {openToAll && <p className="membership-caption">{text('This plan is open to every vehicle today. Untick a vehicle to stop offering the plan to those drivers once published.', 'Mpango huu uko wazi kwa vyombo vyote sasa. Ondoa alama kwenye chombo ili kuacha kuutoa kwa madereva hao ukishachapishwa.')}</p>}
      {vehicleError && <p id="vehicle-picker-error" role="alert" className="vehicle-picker-error">{text('Choose at least one vehicle this plan covers.', 'Chagua angalau chombo kimoja kinachohusika na mpango huu.')}</p>}
    </fieldset>
    {!isNew && <fieldset className="plan-selling"><legend>{text('Selling', 'Uuzaji')}</legend>
      <label><input type="radio" name="plan-selling" checked={onSale} onChange={() => setOnSale(true)}/><span><strong>{text('On sale', 'Inauzwa')}</strong><small>{text('Drivers can buy and renew this plan.', 'Madereva wanaweza kununua na kuhuisha mpango huu.')}</small></span></label>
      <label><input type="radio" name="plan-selling" checked={!onSale} onChange={() => setOnSale(false)}/><span><strong>{text('Retired', 'Imestaafishwa')}</strong><small>{text('Stop selling once published. Members keep the period they paid for, then renew on another plan.', 'Acha kuuza ukishachapishwa. Wanachama hubaki na kipindi walicholipia, kisha huhuisha kwa mpango mwingine.')}</small></span></label>
    </fieldset>}
    <fieldset className="membership-benefit-editor"><legend>{text('Benefits', 'Manufaa')}</legend><p className="membership-caption">{text('One benefit per line, in English and Swahili. Leave every line blank to keep benefits unapproved.', 'Faida moja kwa kila mstari, kwa Kiingereza na Kiswahili. Acha mistari yote wazi ili manufaa yabaki bila idhini.')}</p>
      <ol>{rows.map((item, index) => <li key={item.key}><span className="membership-benefit-number" aria-hidden="true">{index + 1}</span><label><span className="visually-hidden">{text(`Benefit ${index + 1} · English`, `Faida ${index + 1} · Kiingereza`)}</span><input lang="en" placeholder={text('English', 'Kiingereza')} value={item.en} maxLength={200} onChange={event => update(item.key, 'en', event.target.value)}/></label><label><span className="visually-hidden">{text(`Benefit ${index + 1} · Swahili`, `Faida ${index + 1} · Kiswahili`)}</span><input lang="sw" placeholder={text('Swahili', 'Kiswahili')} value={item.sw} maxLength={200} onChange={event => update(item.key, 'sw', event.target.value)}/></label><button type="button" className="membership-benefit-remove" aria-label={text(`Remove benefit ${index + 1}`, `Ondoa faida ${index + 1}`)} disabled={rows.length === 1 && !item.en && !item.sw} onClick={() => setRows(current => current.length === 1 ? [row({ en: '', sw: '' })] : current.filter(other => other.key !== item.key))}><Icon name="close" size={16}/></button></li>)}</ol>
      <Button kind="secondary" type="button" disabled={rows.length >= MAX_BENEFITS} onClick={() => setRows(current => [...current, row({ en: '', sw: '' })])}>{text('Add benefit', 'Ongeza faida')}</Button>{rows.length >= MAX_BENEFITS && <small>{text('A plan can list up to 20 benefits.', 'Mpango unaweza kuorodhesha manufaa hadi 20.')}</small>}
    </fieldset>
    <p className="membership-caption">{isNew && session?.is_super_admin ? text('Save the proposal, then publish with your audited owner approval. Drivers see published plans.','Hifadhi pendekezo, kisha chapisha kwa idhini yako inayorekodiwa. Madereva huona mipango iliyochapishwa.') : isNew ? text('The plan is added only after another administrator approves it and it is published. Drivers then see it in the app.', 'Mpango huongezwa tu baada ya msimamizi mwingine kuuidhinisha na kuuchapisha. Madereva kisha huuona kwenye programu.') : text('Proposing a grace duration does not enable dispatch after expiry.', 'Kupendekeza nyongeza hakuwezeshi ugawaji baada ya kuisha.')}</p>
    {error && <p role="alert">{text('Check the plan code and name, use a whole annual TZS amount and 0–365 grace days or blank, and give every benefit both languages (up to 200 characters).', 'Hakiki msimbo na jina, tumia kiasi kamili cha TZS kwa mwaka na siku 0–365 au wazi, na kila faida iwe na lugha zote mbili (herufi hadi 200).')}</p>}
    <div className="membership-editor-actions"><Button type="submit" disabled={busy || !!draft && draft.version !== currentVersion}>{text('Review draft', 'Kagua rasimu')}</Button><Button kind="secondary" type="button" onClick={onClose}>{text('Cancel', 'Ghairi')}</Button></div></form>
    {preview && <ConfirmDialog reasonOptional title={isNew && !draft ? text(`Save new plan ${preview.code} · TZS ${preview.annual_price_minor / 100} a year`, `Hifadhi mpango mpya ${preview.code} · TZS ${preview.annual_price_minor / 100} kwa mwaka`) : text(`Save ${preview.code} annual proposal · TZS ${preview.annual_price_minor / 100}`, `Hifadhi pendekezo la mwaka ${preview.code} · TZS ${preview.annual_price_minor / 100}`)} version={draft?.version ?? plan?.version ?? 1} currentVersion={currentVersion} canConfirm={!busy} onCancel={() => setPreview(null)} onConfirm={async command => { await saveProposal(draft?.id ?? null, preview, command, command.idempotencyKey); await onSaved(); }}/ >}
  </Panel>;
}

function ProposalActionDialog({ selection, currentVersion, busy, onClose, onSaved }: { selection: Action; currentVersion: number; busy: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const { text } = useMembershipCopy(); const { session } = useStaffSession(); const { record, action, decision } = selection;
  const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [failed, setFailed] = useState(false); const inFlight = useRef(false);
  const permission = action === 'review' ? 'plans.approve' : 'plans.manage'; const title = action === 'submit' && session?.is_super_admin ? text('Submit with owner approval','Wasilisha kwa idhini yako') : action === 'submit' ? text('Submit annual proposal for independent review', 'Wasilisha pendekezo la mwaka kwa ukaguzi huru') : action === 'publish' ? text('Publish approved annual terms', 'Chapisha masharti ya mwaka yaliyoidhinishwa') : decision === 'approve' ? text('Approve annual proposal', 'Idhinisha pendekezo la mwaka') : text('Reject annual proposal', 'Kataa pendekezo la mwaka');
  const valid = currentVersion === record.version && !busy && !!session?.permissions.includes(permission) && (action !== 'review' || session.staff_id !== record.requested_by || session.is_super_admin === true);
  const execute = async (values: ConfirmedCommand) => { if (!valid || inFlight.current) throw new Error('stale'); inFlight.current = true; try { await actOnProposal(record, action, values, values.idempotencyKey, decision); await onSaved(); } finally { inFlight.current = false; } };
  if (failed) return <Panel title={text('Proposal action was not confirmed', 'Hatua ya pendekezo haijathibitishwa')}><p role="alert">{text('Reload current records before retrying. The same request key is retained for a safe retry.', 'Pakia rekodi za sasa kabla ya kujaribu tena. Ufunguo uleule wa ombi umehifadhiwa kwa kurudia salama.')}</p><div className="membership-editor-actions"><Button disabled={!valid} onClick={() => setFailed(false)}>{text('Verify and retry', 'Thibitisha na ujaribu tena')}</Button><Button kind="secondary" onClick={onClose}>{text('Close', 'Funga')}</Button></div></Panel>;
  if (command) return <CriticalActionDialog action={permission} actionLabel={title} contextKey={`membership-plan:${record.id}:${record.version}:${action}:${decision}`} onCancel={onClose} onVerified={() => { void execute(command).catch(() => setFailed(true)); }}/>;
  return <ConfirmDialog reasonOptional={action !== 'review' || decision === 'approve'} title={`${title} · ${record.code} #${record.id}`} version={record.version} currentVersion={currentVersion} canConfirm={valid} onCancel={onClose} onConfirm={async values => { if (action === 'submit') await execute(values); else setCommand(values); }}/ >;
}
