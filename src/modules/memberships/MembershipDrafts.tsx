import { ActionToast } from '../../design/ActionToast';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { actOnProposal, changePlanCode, loadPlans, loadProposals, membershipKeys, planBenefits, publishPlanDirectly, saveProposal, type BenefitItem, type MembershipPlan, type Proposal, type ProposalFields, type ProposalAction } from '../../api/memberships';
import { StaffAuthError } from '../../api/staff-auth';
import { Icon } from '../../design/Icon';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, Panel, ConfirmDialog, StatusBadge, type ConfirmedCommand, Hint } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { ListToolbar, Pager } from '../administration/ListToolbar';
import { MembershipFailure, membershipMoney, useMembershipCopy, useMembershipExpiry } from './MembershipsScreen';
import { VEHICLES, VehicleCoverage, VehicleIcon, planCodePreview, type VehicleType } from './vehicles';
import { Select } from '../../design/Select';

/** plan is null when the proposal adds a plan that is not published yet. */
type Editor = { plan: MembershipPlan | null; draft: Proposal | null };
type Action = { record: Proposal; action: ProposalAction; decision: 'approve' | 'reject' };
type Filter = 'open' | 'published' | 'rejected' | '';
/** Plans grouped for the "Change a plan" picker: each category, then plans open to every vehicle, then retired plans. */
function planGroups(plans: MembershipPlan[], text: (en: string, sw: string) => string) {
  const selling = plans.filter(plan => plan.active);
  return [
    ...VEHICLES.map(vehicle => ({ label: text(...vehicle.name), plans: selling.filter(plan => plan.vehicle_types?.includes(vehicle.id)) })),
    { label: text('Open to every vehicle', 'Wazi kwa vyombo vyote'), plans: selling.filter(plan => plan.vehicle_types === null) },
    { label: text('Retired', 'Imestaafishwa'), plans: plans.filter(plan => !plan.active) },
  ].filter(group => group.plans.length).map(group => ({ ...group, plans: [...group.plans].sort((a, b) => a.annual_price_minor - b.annual_price_minor) }));
}

type Copy = (en: string, sw: string) => string;
/** Why a plan change was refused, in words the administrator can act on. `retry` is false when repeating it can only fail again. */
function planFailure(error: unknown, text: Copy): { message: string; retry: boolean } {
  const status = error instanceof StaffAuthError ? error.status : 0; const code = error instanceof StaffAuthError ? error.code : '';
  if (code === 'code_taken' || code.startsWith('invalid:') && code.includes('new_code')) return { retry: false, message: text('Nothing was changed. That plan code is already in use; choose another code.', 'Hakuna kilichobadilika. Msimbo huo unatumika tayari; chagua msimbo mwingine.') };
  if (status === 409) return { retry: false, message: text('Nothing was changed. The plan or proposal changed after you opened it. Close this, check the current terms and make your change again.', 'Hakuna kilichobadilika. Mpango au pendekezo limebadilika baada ya kulifungua. Funga, angalia masharti ya sasa kisha ufanye mabadiliko tena.') };
  if (status === 422) return { retry: false, message: text('Nothing was changed. The server refused these terms. Check the name, price, vehicles and benefits.', 'Hakuna kilichobadilika. Seva imekataa masharti haya. Kagua jina, bei, vyombo na manufaa.') };
  if (code === 'step_up_required') return { retry: true, message: text('Nothing was changed. Your password check expired. Enter your password again.', 'Hakuna kilichobadilika. Uthibitisho wa nenosiri umeisha muda. Weka nenosiri tena.') };
  if (status === 403) return { retry: false, message: text('Nothing was changed. Your access does not allow this.', 'Hakuna kilichobadilika. Ruhusa zako haziruhusu hatua hii.') };
  return { retry: true, message: text('The server did not confirm the change. Try again; a repeat is never applied twice.', 'Seva haijathibitisha mabadiliko. Jaribu tena; kurudia hakutumiki mara mbili.') };
}

export function MembershipDrafts() {
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession(); const cache = useQueryClient();
  const [filter, setFilter] = useState<Filter>('open'); const [paging, setPaging] = useState({ filter: 'open' as Filter, page: 1 });
  const page = paging.filter === filter ? paging.page : 1;
  const plans = useQuery({ queryKey: membershipKeys.plans, queryFn: ({ signal }) => loadPlans(signal), retry: false });
  const proposals = useQuery({ queryKey: membershipKeys.proposals(page, filter), queryFn: ({ signal }) => loadProposals(page, signal, filter), retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(plans.error ?? proposals.error);
  const [chosen, setEditor] = useState<Editor | null>(null); const [params, setParams] = useSearchParams(); const [action, setAction] = useState<Action | null>(null); const [notice, setNotice] = useState('');
  const [pick, setPick] = useState('');
  const owner = session?.is_super_admin === true;
  const canManage = !!session?.permissions.includes('plans.manage');
  // Owner decision (4 December 2026): only a Super Administrator reviews other administrators' proposals.
  const canReview = owner && !!session?.permissions.includes('plans.approve');
  const current = (record: Proposal) => proposals.isError ? -1 : proposals.data?.data.find(item => item.id === record.id)?.version ?? -1;
  const close = () => { setEditor(null); if (params.has('new') || params.has('plan')) setParams({}, { replace: true }); };
  const refresh = () => cache.invalidateQueries({ queryKey: membershipKeys.all });
  const published = text('Published. Drivers see these terms now. Periods already paid for are unchanged.', 'Imechapishwa. Madereva wanaona masharti haya sasa. Vipindi vilivyolipiwa havijabadilika.');
  const acted = async ({ action: done, decision }: Action) => { setAction(null); setNotice(done === 'publish' ? published : done === 'submit' ? text('Submitted. A Super Administrator reviews it next.', 'Imewasilishwa. Msimamizi Mkuu ataikagua.') : decision === 'approve' ? text('Approved. Publish it to make it live.', 'Imeidhinishwa. Ichapishe ili ianze kutumika.') : text('Rejected. The plan is unchanged.', 'Imekataliwa. Mpango haujabadilika.')); await refresh(); };
  const saved = async () => { close(); setNotice(canReview ? published
    : text('Saved. Submit it for a Super Administrator to review; nothing changes for drivers until it is approved and published.', 'Imehifadhiwa. Iwasilishe ili Msimamizi Mkuu aikague; hakuna kinachobadilika kwa madereva hadi iidhinishwe na kuchapishwa.')); await refresh(); };
  const codeChanged = async (next: string) => { close(); setNotice(text(`Plan code changed to ${next}. Memberships and receipts stay linked to the plan.`, `Msimbo wa mpango umebadilishwa kuwa ${next}. Uanachama na risiti zinabaki zimeunganishwa na mpango.`)); await refresh(); };
  const linked = !chosen && canManage && plans.data ? params.get('new') === '1' ? { plan: null, draft: null } : (() => { const plan = plans.data.data.find(item => item.code === params.get('plan')); return plan ? { plan, draft: null } : null; })() : null;
  const editor = chosen ?? linked;
  const statusLabels = { draft: text('Draft', 'Rasimu'), pending: owner ? text('Awaiting your review', 'Inasubiri ukaguzi wako') : text('Awaiting Super Administrator review', 'Inasubiri ukaguzi wa Msimamizi Mkuu'),
    approved: text('Approved · not published', 'Imeidhinishwa · haijachapishwa'), rejected: text('Rejected', 'Imekataliwa'), published: text('Published', 'Imechapishwa') };
  const open = (next: Editor) => { setNotice(''); setEditor(next); };
  return <div className="memberships-screen proposals-screen"><PageHeader title={text('Plan proposals', 'Mapendekezo ya mipango')}
    above={<Breadcrumbs items={[{ label: text('Memberships', 'Uanachama'), to: '/memberships' }, { label: text('Plan proposals', 'Mapendekezo ya mipango') }]}/>}
    subtitle={owner ? text('As a Super Administrator you add or change plans directly: your change goes live as soon as you confirm it. Proposals from other staff wait below.', 'Kama Msimamizi Mkuu unaongeza au kubadilisha mipango moja kwa moja: mabadiliko yanaanza mara unapothibitisha. Mapendekezo ya wafanyakazi wengine yanasubiri hapa chini.')
      : text('Save a proposal and submit it. A Super Administrator reviews it before it is published. Paid periods are never changed.', 'Hifadhi pendekezo na uliwasilishe. Msimamizi Mkuu hulikagua kabla ya kuchapishwa. Vipindi vilivyolipiwa havibadilishwi.')}/>
    {notice && <ActionToast message={notice}/>}
    {plans.isPending || proposals.isPending ? <LoadingState previousTimestamp={null}/> : plans.isError || proposals.isError ? <MembershipFailure retry={() => { void plans.refetch(); void proposals.refetch(); }}/> : <>
      {canManage && !editor && <div className="proposal-start">
        <Button onClick={() => open({ plan: null, draft: null })}>{text('New plan', 'Mpango mpya')}</Button>
        <span className="proposal-start-or" aria-hidden="true">{text('or', 'au')}</span>
        <form className="proposal-pick" onSubmit={event => { event.preventDefault(); const plan = plans.data.data.find(item => item.id === pick); if (plan) open({ plan, draft: null }); }}>
          <label htmlFor="proposal-plan">{text('Change a plan', 'Badilisha mpango')}</label>
          <Select id="proposal-plan" value={pick} onChange={event => setPick(event.target.value)}>
            <option value="" disabled>{text('Choose a plan…', 'Chagua mpango…')}</option>
            {planGroups(plans.data.data, text).map(group => <optgroup key={group.label} label={group.label}>{group.plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {membershipMoney(plan.annual_price_minor, locale)}</option>)}</optgroup>)}
          </Select>
          <Button kind="secondary" type="submit" disabled={!pick}>{text('Edit plan', 'Hariri mpango')}</Button>
        </form>
      </div>}
      {editor && <ProposalEditor key={editor.draft?.id ?? editor.plan?.id ?? 'new'} editor={editor} presetVehicle={!chosen && editor.plan === null ? VEHICLES.find(item => item.id === params.get('vehicle'))?.id : undefined} currentVersion={editor.draft ? current(editor.draft) : editor.plan?.version ?? 1} busy={proposals.isFetching} publishes={canReview && canManage} onClose={close} onSaved={saved} onRefused={refresh} onCodeChanged={codeChanged}/>}
      <Panel title={text('Proposals', 'Mapendekezo')} className="proposal-list">
        <ListToolbar filter={{ label: text('Proposal status', 'Hali ya pendekezo'), value: filter, onChange: id => { setFilter(id as Filter); setPaging({ filter: id as Filter, page: 1 }); },
          options: [{ id: 'open', label: text('Open', 'Wazi') }, { id: 'published', label: text('Published', 'Zilizochapishwa') }, { id: 'rejected', label: text('Rejected', 'Zilizokataliwa') }, { id: '', label: text('All', 'Zote') }] }}
          count={proposals.data.meta.pagination.total === 1 ? text('1 proposal', 'Pendekezo 1') : text(`${proposals.data.meta.pagination.total} proposals`, `Mapendekezo ${proposals.data.meta.pagination.total}`)}/>
        {!proposals.data.data.length && <p className="list-empty">{filter === 'open' ? text('Nothing waiting. Start with New plan or Change a plan.', 'Hakuna kinachosubiri. Anza na Mpango mpya au Badilisha mpango.') : text('No proposals here.', 'Hakuna mapendekezo hapa.')}</p>}
        <ol className="proposal-cards">{proposals.data.data.map(record => {
          const mine = record.requested_by === session?.staff_id; const live = plans.data.data.find(item => item.code === record.code);
          const benefits = record.benefits?.items ?? []; const outdated = record.outdated; const isOpen = ['draft', 'pending', 'approved'].includes(record.status); const direct = canReview && canManage;
          return <li key={record.id} className={`proposal-card is-${record.status}`}>
            <div className="proposal-card-head">
              <div><h3>{record.name ?? live?.name ?? record.code}</h3><p className="proposal-card-code">{record.code}{record.new_code ? ` → ${record.new_code}` : ''} · #{record.id}{live && record.name && live.name !== record.name ? ` · ${text(`renames “${live.name}”`, `inabadilisha jina “${live.name}”`)}` : ''}</p></div>
              <p className="proposal-card-price"><strong>{membershipMoney(record.annual_price_minor, locale)}</strong> / {text('year', 'mwaka')}</p>
            </div>
            <div className="membership-badges"><StatusBadge status={record.status === 'published' ? 'success' : record.status === 'rejected' ? 'danger' : 'pending'} label={statusLabels[record.status]}/>
              {record.is_new && <StatusBadge status="neutral" label={text('New plan', 'Mpango mpya')}/>}{record.active === false && <StatusBadge status="danger" label={text('Retires plan', 'Inastaafisha mpango')}/>}{outdated && <StatusBadge status="danger" label={text('Out of date', 'Imepitwa na wakati')}/>}</div>
            <VehicleCoverage types={record.vehicle_types}/>
            <p className="proposal-card-meta">{mine ? text('Proposed by you', 'Umependekeza wewe') : text(`Proposed by #${record.requested_by}`, `Imependekezwa na #${record.requested_by}`)} · {text('version', 'toleo')} {record.version} · {record.grace_days === null ? text('no grace period proposed', 'hakuna muda wa nyongeza') : text(`${record.grace_days} grace days`, `siku ${record.grace_days} za nyongeza`)}</p>
            {benefits.length > 0 ? <details className="proposal-card-benefits"><summary>{text(`${benefits.length} benefits`, `Manufaa ${benefits.length}`)}</summary><BenefitList items={benefits} bilingual/></details>
              : <p className="proposal-card-meta">{text('Benefits not proposed', 'Manufaa hayajapendekezwa')}</p>}
            {outdated && <p className="proposal-card-wait">{direct ? live || record.is_new ? text('The plan changed after this was saved, so it cannot be published as it stands. Check it against the current plan and publish, or reject it.', 'Mpango ulibadilika baada ya hili kuhifadhiwa, kwa hiyo haliwezi kuchapishwa lilivyo. Lilinganishe na mpango wa sasa kisha uchapishe, au ulikatae.') : text('The plan this was written for no longer has this code. Reject it and edit the current plan.', 'Mpango wa pendekezo hili hauna tena msimbo huu. Likatae kisha uhariri mpango wa sasa.')
              : text('The plan changed after this was saved, so it can no longer go ahead. Make a new proposal from the current plan.', 'Mpango ulibadilika baada ya hili kuhifadhiwa, kwa hiyo haliwezi kuendelea. Andaa pendekezo jipya kutoka mpango wa sasa.')}</p>}
            <div className="proposal-card-actions">
              {direct ? isOpen && (outdated ? !!live || record.is_new : record.status === 'draft') && <Button kind={outdated ? 'primary' : 'secondary'} disabled={proposals.isFetching} onClick={() => open({ plan: live ?? null, draft: record })}>{text('Edit and publish', 'Hariri na uchapishe')}</Button>
                : record.status === 'draft' && !outdated && mine && canManage && <><Button kind="secondary" disabled={proposals.isFetching} onClick={() => open({ plan: live ?? null, draft: record })}>{text('Edit draft', 'Hariri rasimu')}</Button>
                  <Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'submit', decision: 'approve' })}>{text('Submit for review', 'Wasilisha kwa ukaguzi')}</Button></>}
              {record.status === 'pending' && !outdated && canReview && <Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'approve' })}>{text('Approve', 'Idhinisha')}</Button>}
              {record.status === 'pending' && !owner && !outdated && <p className="proposal-card-wait">{text('Waiting for a Super Administrator to review.', 'Inasubiri Msimamizi Mkuu aikague.')}</p>}
              {!outdated && (record.status === 'approved' || direct && isOpen) && canManage && <Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'publish', decision: 'approve' })}>{record.status === 'approved' ? text('Publish', 'Chapisha') : text('Publish now', 'Chapisha sasa')}</Button>}
              {isOpen && canReview && <Button kind="secondary" disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'reject' })}>{text('Reject', 'Kataa')}</Button>}
            </div>
          </li>;
        })}</ol>
        <Pager page={page} last={proposals.data.meta.pagination.last_page} onPage={value => { setEditor(null); setAction(null); setPaging({ filter, page: value }); }} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>
      </Panel>
    </>}
    {action && <ProposalActionDialog key={`${action.record.id}:${action.action}:${action.decision}`} selection={action} currentVersion={current(action.record)} onClose={() => setAction(null)} onSaved={() => acted(action)} onRefused={refresh}/>}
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
function ProposalEditor({ editor, presetVehicle, currentVersion, busy, publishes, onClose, onSaved, onRefused, onCodeChanged }: { editor: Editor; /** The editor's submit puts the terms live (Super Administrator) instead of saving a proposal. */ publishes: boolean; onRefused: () => Promise<void>; presetVehicle?: VehicleType | undefined; currentVersion: number; busy: boolean; onClose: () => void; onSaved: () => Promise<void>; onCodeChanged: (code: string) => Promise<void> }) {
  const { text } = useMembershipCopy(); const { session } = useStaffSession(); const { plan, draft } = editor; const isNew = draft ? draft.is_new : plan === null;
  const [name, setName] = useState(draft?.name ?? plan?.name ?? '');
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
  // The plan version these terms were edited from: if the plan moves on while the editor is open, publishing is refused rather than overwriting it.
  const [planVersion] = useState(plan?.version ?? null);
  const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [refusal, setRefusal] = useState(''); const [publishing, setPublishing] = useState(false);
  // An unconfirmed attempt keeps its request key while its content is unchanged, so trying again cannot add a plan twice.
  const attempt = useRef<{ content: string; key: string } | null>(null);
  const publish = async (fields: ProposalFields, confirmed: ConfirmedCommand) => {
    const content = JSON.stringify([fields, confirmed.reason]);
    if (attempt.current?.content !== content) attempt.current = { content, key: confirmed.idempotencyKey };
    setPreview(null); setCommand(null); setPublishing(true);
    try { await publishPlanDirectly(fields, planVersion, draft, confirmed, attempt.current.key); }
    catch (failure) { setRefusal(planFailure(failure, text).message); setPublishing(false); await onRefused(); return; }
    await onSaved();
  };
  const update = (key: number, field: 'en' | 'sw', value: string) => setRows(current => current.map(item => item.key === key ? { ...item, [field]: value } : item));
  // New plans get their code from category and name (API-generated); a saved new draft shows the API's code, which follows edits until publication.
  const generated = isNew ? planCodePreview(name, vehicles) : null;
  const code = isNew ? draft && generated === draft.code.replace(/^(.+-\d{2})-\d+$/, '$1') ? draft.code : generated : plan?.code ?? draft?.code ?? null;
  // Owner decision (5 December 2026): a code changes at once only while nobody has subscribed; after that a Super Administrator approves it.
  const subscribers = plan?.subscriber_count ?? null; const owner = session?.is_super_admin === true;
  const direct = !isNew && !draft && plan !== null && (subscribers === 0 || owner) && !!session?.permissions.includes('plans.manage');
  const [newCode, setNewCode] = useState<string | null>(draft?.new_code ?? null); const [codeEdit, setCodeEdit] = useState<string | null>(null); const [codeTried, setCodeTried] = useState(false);
  const [codeConfirm, setCodeConfirm] = useState(false); const [codeCommand, setCodeCommand] = useState<ConfirmedCommand | null>(null); const [codeFailed, setCodeFailed] = useState(false);
  const codeInvalid = codeEdit !== null && (!/^[A-Z][A-Z0-9_-]{1,19}$/.test(codeEdit) || codeEdit === code);
  const subscriberText = subscribers === null ? '' : subscribers === 1 ? text('1 subscriber', 'Mwanachama 1') : text(`${subscribers} subscribers`, `Wanachama ${subscribers}`);
  const codeHint = isNew ? '' : newCode && publishes ? text('Changes when you publish.', 'Hubadilika unapochapisha.') : newCode ? text('Changes on publication, after Super Administrator review.', 'Hubadilika ukichapishwa, baada ya ukaguzi wa Msimamizi Mkuu.')
    : subscribers === 0 ? text('No subscribers yet, so the code can change now.', 'Bado hakuna wanachama, kwa hiyo msimbo unaweza kubadilishwa sasa.')
    : subscribers !== null && owner ? text(`${subscriberText}. As a Super Administrator you can change it; your approval is recorded.`, `${subscriberText}. Kama Msimamizi Mkuu unaweza kuubadilisha; idhini yako inarekodiwa.`)
    : subscribers !== null ? text(`${subscriberText}. A code change goes into this proposal for Super Administrator review.`, `${subscriberText}. Mabadiliko ya msimbo huingia kwenye pendekezo hili kwa ukaguzi wa Msimamizi Mkuu.`)
    : text('Once drivers subscribe, a code change needs Super Administrator review.', 'Madereva wakishajiunga, kubadilisha msimbo kunahitaji ukaguzi wa Msimamizi Mkuu.');
  const applyCode = () => { setCodeTried(true); if (codeEdit === null || codeInvalid) return; if (direct) setCodeConfirm(true); else { setNewCode(codeEdit); setCodeEdit(null); setCodeTried(false); } };
  const title = isNew ? text('New plan', 'Mpango mpya') : `${text('Change', 'Badilisha')} · ${plan?.name ?? draft?.name ?? code ?? ''}`;
  return <Panel title={title} className="membership-editor"><form noValidate onSubmit={event => {
    event.preventDefault(); const price = Number(amount); const days = grace === '' ? null : Number(grace);
    const filled = rows.filter(item => item.en.trim() || item.sw.trim()).map(item => ({ en: item.en.trim(), sw: item.sw.trim() }));
    const noVehicle = vehicles.length === 0; setVehicleError(noVehicle);
    const fieldsInvalid = name.trim().length < 2 || name.trim().length > 80 || !/^\d+$/.test(amount) || !Number.isSafeInteger(price) || price < 1 || price > 100000000
      || (grace !== '' && (!/^\d+$/.test(grace) || days === null || days > 365)) || filled.length > MAX_BENEFITS || filled.some(item => !item.en || !item.sw || item.en.length > 200 || item.sw.length > 200);
    if (fieldsInvalid || noVehicle) { setError(fieldsInvalid); return; }
    setError(false); setRefusal(''); setPreview({ code: isNew ? undefined : code ?? undefined, new_code: isNew ? undefined : newCode, name: isNew || name.trim() !== (plan?.name ?? '') ? name.trim() : undefined, annual_price_minor: price * 100, grace_days: days, vehicle_types: VEHICLES.map(item => item.id).filter(id => vehicles.includes(id)), active: isNew ? undefined : onSale, benefits: filled.length ? { items: filled } : null });
  }}>
    <div className="membership-editor-pair">
      <div className="membership-field"><label>{text('Plan name', 'Jina la mpango')}<input value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder={isNew ? text('e.g. Bodaboda Entry', 'mf. Bodaboda Entry') : undefined} aria-describedby="plan-name-hint"/></label><small id="plan-name-hint">{isNew ? publishes ? text('Shown to drivers.', 'Huonekana kwa madereva.') : text('Shown to drivers. Renaming later is a proposal too.', 'Huonekana kwa madereva. Kubadilisha jina baadaye ni pendekezo pia.') : publishes ? text('Drivers see a new name as soon as you publish.', 'Madereva wanaona jina jipya mara unapochapisha.') : text('Renaming applies to drivers once this proposal is published.', 'Jina jipya linaonekana kwa madereva pendekezo likishachapishwa.')}</small></div>
      <div className="membership-field"><span className="membership-field-label" id="plan-code-label">{text('Plan code', 'Msimbo wa mpango')}</span>
        <p className="membership-field-static membership-code" aria-labelledby="plan-code-label" aria-live="polite">{code ?? <span className="membership-code-pending">{text('Name the plan and pick a category', 'Taja mpango na uchague aina')}</span>}{newCode && <><span className="membership-code-arrow" aria-label={text('changes to', 'inabadilika kuwa')}>→</span>{newCode}</>}
          {!isNew && codeEdit === null && <button type="button" className="membership-code-edit" onClick={() => { setCodeEdit(newCode ?? ''); setCodeTried(false); }}>{text('Change code…', 'Badilisha msimbo…')}</button>}</p>
        <small>{isNew ? text('Generated from category and name, e.g. Boda boda · Bodaboda Entry → BBE-26. A taken code gets -2.', 'Hutokana na aina na jina, mf. Bodaboda · Bodaboda Entry → BBE-26. Msimbo uliotumika hupata -2.') : codeHint}</small>
    {codeEdit !== null && <div className="membership-code-change" role="group" aria-labelledby="code-change-title">
      <h3 id="code-change-title">{text(`Change code ${code ?? ''}`, `Badilisha msimbo ${code ?? ''}`)}</h3>
      <p>{direct ? subscribers === 0 ? text('Nobody has subscribed to this plan, so the new code applies as soon as you confirm with your password.', 'Hakuna aliyejiunga na mpango huu, kwa hiyo msimbo mpya unatumika mara utakapothibitisha kwa nenosiri.') : text(`${subscriberText} hold or have held this plan. As a Super Administrator your change applies at once and your approval is recorded.`, `${subscriberText} wana au walikuwa na mpango huu. Kama Msimamizi Mkuu mabadiliko yako yanatumika mara moja na idhini yako inarekodiwa.`)
        : text('The new code is part of this proposal. It applies when a Super Administrator has reviewed and the proposal is published.', 'Msimbo mpya ni sehemu ya pendekezo hili. Unatumika baada ya Msimamizi Mkuu kukagua na pendekezo kuchapishwa.')}</p>
      <label>{text('New code', 'Msimbo mpya')}<input value={codeEdit} onChange={event => setCodeEdit(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} maxLength={20} autoCapitalize="characters" spellCheck={false} aria-invalid={codeTried && codeInvalid} aria-describedby="code-change-hint" onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyCode(); } }}/></label>
      <small id="code-change-hint">{text('2–20 capital letters, digits, - or _, starting with a letter, e.g. BBE-26.', 'Herufi kubwa, tarakimu, - au _ 2–20, ikianza na herufi, mf. BBE-26.')}</small>
      {codeTried && codeInvalid && <p role="alert">{codeEdit === code ? text('That is the current code.', 'Huo ndio msimbo wa sasa.') : text('Use 2–20 capital letters, digits, - or _, starting with a letter.', 'Tumia herufi kubwa, tarakimu, - au _ 2–20, ikianza na herufi.')}</p>}
      {codeFailed && <p role="alert">{text('The code was not changed. It may already be in use, the plan may have changed, or it has open proposals. Reload and try again.', 'Msimbo haujabadilishwa. Huenda unatumika tayari, mpango umebadilika, au una mapendekezo yaliyo wazi. Pakia upya ujaribu tena.')}</p>}
      <div className="membership-editor-actions"><Button onClick={applyCode}>{direct ? text('Change code now…', 'Badilisha msimbo sasa…') : text('Add to proposal', 'Ongeza kwenye pendekezo')}</Button>
        {newCode && !direct && <Button kind="secondary" onClick={() => { setNewCode(null); setCodeEdit(null); }}>{text(`Keep ${code ?? ''}`, `Baki na ${code ?? ''}`)}</Button>}
        <Button kind="ghost" onClick={() => { setCodeEdit(null); setCodeFailed(false); }}>{text('Cancel', 'Ghairi')}</Button></div>
    </div>}
      </div></div>
    <div className="membership-editor-pair"><label>{text('Annual price (TZS)', 'Bei ya mwaka (TZS)')}<input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)} required maxLength={9}/></label><label>{text('Grace days (blank = unapproved)', 'Siku za nyongeza (wazi = haijaidhinishwa)')}<input inputMode="numeric" value={grace} onChange={event => setGrace(event.target.value)} maxLength={3}/></label></div>
    <fieldset className="vehicle-picker" aria-describedby={vehicleError ? 'vehicle-picker-error' : undefined}><legend>{text('Vehicles this plan covers', 'Vyombo vinavyohusika na mpango huu')}</legend>
      <Hint>{text('Choose one or more. Drivers only see, buy and renew plans that cover their vehicle.', 'Chagua kimoja au zaidi. Madereva huona, hununua na kuhuisha mipango inayohusu chombo chao pekee.')}</Hint>
      <div className="vehicle-options">{VEHICLES.map(item => <label key={item.id} className="vehicle-option"><input type="checkbox" checked={vehicles.includes(item.id)} onChange={event => { setVehicleError(false); setVehicles(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id)); }}/>
        <VehicleIcon type={item.id} size={28}/><span><strong>{text(...item.name)}</strong><small>{text(...item.hint)}</small></span></label>)}</div>
      {openToAll && <p className="membership-caption">{text('This plan is open to every vehicle today. Untick a vehicle to stop offering the plan to those drivers once published.', 'Mpango huu uko wazi kwa vyombo vyote sasa. Ondoa alama kwenye chombo ili kuacha kuutoa kwa madereva hao ukishachapishwa.')}</p>}
      {vehicleError && <p id="vehicle-picker-error" role="alert" className="vehicle-picker-error">{text('Choose at least one vehicle this plan covers.', 'Chagua angalau chombo kimoja kinachohusika na mpango huu.')}</p>}
    </fieldset>
    {!isNew && <fieldset className="plan-selling"><legend>{text('Selling', 'Uuzaji')}</legend>
      <label><input type="radio" name="plan-selling" checked={onSale} onChange={() => setOnSale(true)}/><span><strong>{text('On sale', 'Inauzwa')}</strong><small>{text('Drivers can buy and renew this plan.', 'Madereva wanaweza kununua na kuhuisha mpango huu.')}</small></span></label>
      <label><input type="radio" name="plan-selling" checked={!onSale} onChange={() => setOnSale(false)}/><span><strong>{text('Retired', 'Imestaafishwa')}</strong><small>{text('Stop selling once published. Members keep the period they paid for, then renew on another plan.', 'Acha kuuza ukishachapishwa. Wanachama hubaki na kipindi walicholipia, kisha huhuisha kwa mpango mwingine.')}</small></span></label>
    </fieldset>}
    <fieldset className="membership-benefit-editor"><legend>{text('Benefits', 'Manufaa')}</legend><Hint>{text('One benefit per line, in English and Swahili. Leave every line blank to keep benefits unapproved.', 'Faida moja kwa kila mstari, kwa Kiingereza na Kiswahili. Acha mistari yote wazi ili manufaa yabaki bila idhini.')}</Hint>
      <ol>{rows.map((item, index) => <li key={item.key}><span className="membership-benefit-number" aria-hidden="true">{index + 1}</span><label><span className="visually-hidden">{text(`Benefit ${index + 1} · English`, `Faida ${index + 1} · Kiingereza`)}</span><input lang="en" placeholder={text('English', 'Kiingereza')} value={item.en} maxLength={200} onChange={event => update(item.key, 'en', event.target.value)}/></label><label><span className="visually-hidden">{text(`Benefit ${index + 1} · Swahili`, `Faida ${index + 1} · Kiswahili`)}</span><input lang="sw" placeholder={text('Swahili', 'Kiswahili')} value={item.sw} maxLength={200} onChange={event => update(item.key, 'sw', event.target.value)}/></label><button type="button" className="membership-benefit-remove" aria-label={text(`Remove benefit ${index + 1}`, `Ondoa faida ${index + 1}`)} disabled={rows.length === 1 && !item.en && !item.sw} onClick={() => setRows(current => current.length === 1 ? [row({ en: '', sw: '' })] : current.filter(other => other.key !== item.key))}><Icon name="close" size={16}/></button></li>)}</ol>
      <Button kind="secondary" type="button" disabled={rows.length >= MAX_BENEFITS} onClick={() => setRows(current => [...current, row({ en: '', sw: '' })])}>{text('Add benefit', 'Ongeza faida')}</Button>{rows.length >= MAX_BENEFITS && <small>{text('A plan can list up to 20 benefits.', 'Mpango unaweza kuorodhesha manufaa hadi 20.')}</small>}
    </fieldset>
    <p className="membership-caption">{isNew && publishes ? text('Drivers can buy the plan as soon as you publish it. Your approval is recorded.', 'Madereva wanaweza kununua mpango mara unapouchapisha. Idhini yako inarekodiwa.') : isNew ? text('The plan is added only after another administrator approves it and it is published. Drivers then see it in the app.', 'Mpango huongezwa tu baada ya msimamizi mwingine kuuidhinisha na kuuchapisha. Madereva kisha huuona kwenye programu.') : publishes ? text('Grace days alone do not enable dispatch after expiry.', 'Siku za nyongeza pekee haziwezeshi ugawaji baada ya kuisha.') : text('Proposing a grace duration does not enable dispatch after expiry.', 'Kupendekeza nyongeza hakuwezeshi ugawaji baada ya kuisha.')}</p>
    {error && <p role="alert">{text('Check the plan name, use a whole annual TZS amount and 0–365 grace days or blank, and give every benefit both languages (up to 200 characters).', 'Hakiki jina, tumia kiasi kamili cha TZS kwa mwaka na siku 0–365 au wazi, na kila faida iwe na lugha zote mbili (herufi hadi 200).')}</p>}
    {refusal && <p role="alert">{refusal}</p>}
    <div className="membership-editor-actions"><Button type="submit" disabled={publishes ? publishing : busy || !!draft && draft.version !== currentVersion}>{publishing ? text('Publishing…', 'Inachapisha…') : publishes ? isNew ? text('Publish plan', 'Chapisha mpango') : text('Publish changes', 'Chapisha mabadiliko') : text('Review draft', 'Kagua rasimu')}</Button><Button kind="secondary" type="button" onClick={onClose}>{text('Cancel', 'Ghairi')}</Button></div></form>
    {codeConfirm && plan && codeEdit && !codeCommand && <ConfirmDialog title={text(`Change plan code ${plan.code} → ${codeEdit}`, `Badilisha msimbo wa mpango ${plan.code} → ${codeEdit}`)} version={plan.version} currentVersion={currentVersion} canConfirm={!busy} onCancel={() => setCodeConfirm(false)} onConfirm={async command => { setCodeCommand(command); }}/>}
    {codeCommand && plan && codeEdit && <CriticalActionDialog action="plans.manage" actionLabel={text(`Change plan code to ${codeEdit}`, `Badilisha msimbo kuwa ${codeEdit}`)} contextKey={`membership-plan-code:${plan.id}:${plan.version}:${codeEdit}`} onCancel={() => { setCodeCommand(null); setCodeConfirm(false); }}
      onVerified={() => { const command = codeCommand; setCodeCommand(null); setCodeConfirm(false); void changePlanCode(plan.id, codeEdit, command, command.idempotencyKey).then(() => onCodeChanged(codeEdit)).catch(() => setCodeFailed(true)); }}/>}
    {preview && publishes && !command && <ConfirmDialog reasonOptional title={isNew ? text(`Publish new plan ${preview.name} (${code})`, `Chapisha mpango mpya ${preview.name} (${code})`) : text(`Publish changes to ${preview.name ?? plan?.name ?? code} (${code})`, `Chapisha mabadiliko ya ${preview.name ?? plan?.name ?? code} (${code})`)}
      description={<p>{text(`TZS ${(preview.annual_price_minor / 100).toLocaleString('en')} a year${preview.active === false ? ', retired' : ''}. Drivers see this as soon as you enter your password. Periods already paid for do not change.`, `TZS ${(preview.annual_price_minor / 100).toLocaleString('en')} kwa mwaka${preview.active === false ? ', imestaafishwa' : ''}. Madereva wanaona hili mara unapoweka nenosiri. Vipindi vilivyolipiwa havibadiliki.`)}</p>}
      version={planVersion ?? 1} currentVersion={planVersion ?? 1} canConfirm onCancel={() => setPreview(null)} onConfirm={async confirmed => { setCommand(confirmed); }}/>}
    {preview && command && <CriticalActionDialog action="plans.manage" actionLabel={isNew ? text('Publish new plan', 'Chapisha mpango mpya') : text('Publish plan changes', 'Chapisha mabadiliko ya mpango')} contextKey={`membership-plan-direct:${plan?.id ?? 'new'}:${planVersion}:${draft?.id ?? ''}`} onCancel={() => { setCommand(null); setPreview(null); }} onVerified={() => { void publish(preview, command); }}/>}
    {preview && !publishes && <ConfirmDialog reasonOptional title={isNew && !draft ? text(`Save new plan ${preview.name} (${code}) · TZS ${preview.annual_price_minor / 100} a year`, `Hifadhi mpango mpya ${preview.name} (${code}) · TZS ${preview.annual_price_minor / 100} kwa mwaka`) : text(`Save ${preview.name ?? plan?.name ?? draft?.name ?? code} (${code}) proposal · TZS ${preview.annual_price_minor / 100} a year`, `Hifadhi pendekezo la ${preview.name ?? plan?.name ?? draft?.name ?? code} (${code}) · TZS ${preview.annual_price_minor / 100} kwa mwaka`)} version={draft?.version ?? plan?.version ?? 1} currentVersion={currentVersion} canConfirm={!busy} onCancel={() => setPreview(null)} onConfirm={async command => { await saveProposal(draft?.id ?? null, preview, command, command.idempotencyKey); await onSaved(); }}/ >}
  </Panel>;
}

function ProposalActionDialog({ selection, currentVersion, onClose, onSaved, onRefused }: { selection: Action; currentVersion: number; onClose: () => void; onSaved: () => Promise<void>; onRefused: () => Promise<void> }) {
  const { text } = useMembershipCopy(); const { session } = useStaffSession(); const { record, action, decision } = selection;
  const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [failed, setFailed] = useState<{ message: string; retry: boolean } | null>(null); const inFlight = useRef(false);
  const permission = action === 'review' ? 'plans.approve' : 'plans.manage'; const title = action === 'submit' && session?.is_super_admin ? text('Submit with owner approval','Wasilisha kwa idhini yako') : action === 'submit' ? text('Submit annual proposal for independent review', 'Wasilisha pendekezo la mwaka kwa ukaguzi huru') : action === 'publish' ? record.status === 'approved' ? text('Publish approved annual terms', 'Chapisha masharti ya mwaka yaliyoidhinishwa') : text('Publish annual terms', 'Chapisha masharti ya mwaka') : decision === 'approve' ? text('Approve annual proposal', 'Idhinisha pendekezo la mwaka') : text('Reject annual proposal', 'Kataa pendekezo la mwaka');
  // A background refresh must not void a confirmed action: only a changed version does.
  const valid = currentVersion === record.version && !!session?.permissions.includes(permission) && (action !== 'review' || session.staff_id !== record.requested_by || session.is_super_admin === true);
  const execute = async (values: ConfirmedCommand) => { if (!valid || inFlight.current) throw new StaffAuthError(409, 'version_conflict'); inFlight.current = true; try { await actOnProposal(record, action, values, values.idempotencyKey, decision); await onSaved(); } finally { inFlight.current = false; } };
  if (failed) return <Panel title={text('The proposal was not changed', 'Pendekezo halijabadilishwa')}><p role="alert">{failed.message}</p><div className="membership-editor-actions">{failed.retry && <Button disabled={!valid} onClick={() => setFailed(null)}>{text('Try again', 'Jaribu tena')}</Button>}<Button kind="secondary" onClick={onClose}>{text('Close', 'Funga')}</Button></div></Panel>;
  if (command) return <CriticalActionDialog action={permission} actionLabel={title} contextKey={`membership-plan:${record.id}:${record.version}:${action}:${decision}`} onCancel={onClose} onVerified={() => { void execute(command).catch(failure => { setFailed(planFailure(failure, text)); void onRefused(); }); }}/>;
  return <ConfirmDialog reasonOptional={action !== 'review' || decision === 'approve'} title={`${title} · ${record.code} #${record.id}`} version={record.version} currentVersion={currentVersion} canConfirm={valid} onCancel={onClose} onConfirm={async values => { if (action === 'submit') await execute(values); else setCommand(values); }}/ >;
}
