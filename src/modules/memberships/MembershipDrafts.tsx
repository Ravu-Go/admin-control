import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { actOnProposal, loadPlans, loadProposals, membershipKeys, saveProposal, type MembershipPlan, type Proposal, type ProposalFields, type ProposalAction } from '../../api/memberships';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, Panel, ConfirmDialog, StatusBadge, type ConfirmedCommand } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { Pager } from '../administration/ListToolbar';
import { MembershipFailure, membershipMoney, useMembershipCopy, useMembershipExpiry } from './MembershipsScreen';

type Editor = { plan: MembershipPlan; draft: Proposal | null };
type Action = { record: Proposal; action: ProposalAction; decision: 'approve' | 'reject' };
export function MembershipDrafts() {
  const { text, locale } = useMembershipCopy(); const { session } = useStaffSession(); const cache = useQueryClient(); const [page, setPage] = useState(1);
  const plans = useQuery({ queryKey: membershipKeys.plans, queryFn: ({ signal }) => loadPlans(signal), retry: false });
  const proposals = useQuery({ queryKey: membershipKeys.proposals(page), queryFn: ({ signal }) => loadProposals(page, signal), retry: false, refetchInterval: 30_000 });
  useMembershipExpiry(plans.error ?? proposals.error);
  const [editor, setEditor] = useState<Editor | null>(null); const [action, setAction] = useState<Action | null>(null); const [notice, setNotice] = useState('');
  const canManage = !!session?.permissions.includes('plans.manage'); const canApprove = !!session?.permissions.includes('plans.approve');
  const current = (record: Proposal) => proposals.isError ? -1 : proposals.data?.data.find(item => item.id === record.id)?.version ?? -1;
  const saved = async () => { setEditor(null); setAction(null); setNotice(text('Proposal recorded. Published terms change only after independent review and explicit publication.', 'Pendekezo limerekodiwa. Masharti hubadilika baada ya ukaguzi huru na uchapishaji wa wazi.')); await cache.invalidateQueries({ queryKey: membershipKeys.all }); };
  const statusLabels = { draft: text('Draft', 'Rasimu'), pending: text('Awaiting independent review', 'Inasubiri ukaguzi huru'), approved: text('Approved · not published', 'Imeidhinishwa · haijachapishwa'), rejected: text('Rejected', 'Imekataliwa'), published: text('Published', 'Imechapishwa') };
  return <div className="memberships-screen"><PageHeader title={text('Membership plan proposals', 'Mapendekezo ya mipango ya uanachama')} above={<Link to="/memberships">{text('Back to memberships', 'Rudi kwenye uanachama')}</Link>} subtitle={text('Draft → independent approval → explicit publication · Annual billing only', 'Rasimu → idhini huru → uchapishaji wa wazi · Malipo ya mwaka pekee')}/>
    <p className="membership-caption">{text('A proposer cannot approve their own terms. Review and publication each require password verification. Existing paid periods are retained.', 'Mpendekezaji hawezi kuidhinisha masharti yake. Ukaguzi na uchapishaji kila moja huhitaji uthibitisho wa nenosiri. Vipindi vilivyolipiwa huhifadhiwa.')}</p>
    {notice && <p role="status">{notice}</p>}
    {plans.isPending || proposals.isPending ? <LoadingState previousTimestamp={null}/> : plans.isError || proposals.isError ? <MembershipFailure retry={() => { void plans.refetch(); void proposals.refetch(); }}/> : <>
      {canManage && <Panel title={text('Start a plan proposal', 'Anza pendekezo la mpango')}><div className="membership-editor-actions">{plans.data.data.map(plan => <Button kind="secondary" key={plan.id} onClick={() => { setNotice(''); setEditor({ plan, draft: null }); }}>{text(`Draft ${plan.code}`, `Rasimu ya ${plan.code}`)}</Button>)}</div></Panel>}
      {editor && <ProposalEditor key={editor.draft?.id ?? editor.plan.id} editor={editor} currentVersion={editor.draft ? current(editor.draft) : editor.plan.version} busy={proposals.isFetching} onClose={() => setEditor(null)} onSaved={saved}/>}
      <Panel title={text('Saved proposals', 'Mapendekezo yaliyohifadhiwa')}>
        {!proposals.data.data.length && <p>{text('No console plan proposals have been recorded.', 'Hakuna mapendekezo ya mpango yaliyorekodiwa kwenye kituo.')}</p>}
        {proposals.data.data.map(record => <article key={record.id} className="membership-proposal"><h3>{record.code} · #{record.id} · {membershipMoney(record.annual_price_minor, locale)} / {text('year', 'mwaka')}</h3><div><StatusBadge status={record.status === 'published' ? 'success' : record.status === 'rejected' ? 'danger' : 'pending'} label={statusLabels[record.status]}/></div><p>{text('Proposer', 'Mpendekezaji')} #{record.requested_by} · {text('Version', 'Toleo')} {record.version}</p><p>{record.grace_days === null ? text('Grace period not proposed', 'Muda wa nyongeza haujapendekezwa') : text(`Proposed grace: ${record.grace_days} days`, `Nyongeza iliyopendekezwa: siku ${record.grace_days}`)}</p>{record.benefits ? <div className="membership-copy"><p lang="en"><strong>EN</strong> · {record.benefits.en}</p><p lang="sw"><strong>SW</strong> · {record.benefits.sw}</p></div> : <p>{text('Tier benefits not proposed', 'Manufaa ya daraja hayajapendekezwa')}</p>}<div className="membership-editor-actions">
          {record.status === 'draft' && record.requested_by === session?.staff_id && canManage && <><Button kind="secondary" disabled={proposals.isFetching} onClick={() => { const plan = plans.data.data.find(item => item.code === record.code); if (plan) setEditor({ plan, draft: record }); }}>{text('Edit draft', 'Hariri rasimu')}</Button><Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'submit', decision: 'approve' })}>{text('Submit for review', 'Wasilisha kwa ukaguzi')}</Button></>}
          {record.status === 'pending' && record.requested_by !== session?.staff_id && canApprove && <><Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'approve' })}>{text('Approve proposal', 'Idhinisha pendekezo')}</Button><Button kind="secondary" disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'review', decision: 'reject' })}>{text('Reject proposal', 'Kataa pendekezo')}</Button></>}
          {record.status === 'pending' && record.requested_by === session?.staff_id && <p>{text('A different administrator must review your proposal.', 'Msimamizi mwingine lazima akague pendekezo lako.')}</p>}
          {record.status === 'approved' && canManage && <Button disabled={proposals.isFetching} onClick={() => setAction({ record, action: 'publish', decision: 'approve' })}>{text('Publish approved terms', 'Chapisha masharti yaliyoidhinishwa')}</Button>}
        </div></article>)}
        <Pager page={page} last={proposals.data.meta.pagination.last_page} onPage={value => { setEditor(null); setAction(null); setPage(value); }} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>
      </Panel>
    </>}
    {action && <ProposalActionDialog key={`${action.record.id}:${action.action}:${action.decision}`} selection={action} currentVersion={current(action.record)} busy={proposals.isFetching} onClose={() => setAction(null)} onSaved={saved}/>}
  </div>;
}

function ProposalEditor({ editor, currentVersion, busy, onClose, onSaved }: { editor: Editor; currentVersion: number; busy: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const { text } = useMembershipCopy(); const { plan, draft } = editor;
  const [amount, setAmount] = useState(String((draft?.annual_price_minor ?? plan.annual_price_minor) / 100));
  const [grace, setGrace] = useState(draft?.grace_days === null || (!draft && plan.grace_days === null) ? '' : String(draft?.grace_days ?? plan.grace_days ?? ''));
  const baseCopy = draft?.benefits ?? plan.benefits;
  const [en, setEn] = useState(typeof baseCopy?.en === 'string' ? baseCopy.en : ''); const [sw, setSw] = useState(typeof baseCopy?.sw === 'string' ? baseCopy.sw : '');
  const [preview, setPreview] = useState<ProposalFields | null>(null); const [error, setError] = useState(false);
  return <Panel title={`${text('Draft', 'Rasimu')} · ${plan.code}`} className="membership-editor"><form onSubmit={event => {
    event.preventDefault(); const price = Number(amount); const days = grace === '' ? null : Number(grace);
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(price) || price < 1 || price > 100000000 || (grace !== '' && (!/^\d+$/.test(grace) || !Number.isInteger(days) || days === null || days > 365)) || ((en.trim() === '') !== (sw.trim() === '')) || en.length > 4000 || sw.length > 4000) { setError(true); return; }
    setError(false); setPreview({ code: plan.code, annual_price_minor: price * 100, grace_days: days, benefits: en.trim() ? { en: en.trim(), sw: sw.trim() } : null });
  }}><label>{text('Annual price (TZS)', 'Bei ya mwaka (TZS)')}<input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)} required maxLength={9}/></label><label>{text('Grace days (blank = unapproved)', 'Siku za nyongeza (wazi = haijaidhinishwa)')}<input inputMode="numeric" value={grace} onChange={event => setGrace(event.target.value)} maxLength={3}/></label><label>{text('Tier benefits · English', 'Manufaa ya daraja · Kiingereza')}<textarea lang="en" value={en} onChange={event => setEn(event.target.value)} maxLength={4000}/></label><label>{text('Tier benefits · Swahili', 'Manufaa ya daraja · Kiswahili')}<textarea lang="sw" value={sw} onChange={event => setSw(event.target.value)} maxLength={4000}/></label><p className="membership-caption">{text('Leave both benefit fields blank to keep entitlements unapproved. Proposing a grace duration does not enable dispatch after expiry.', 'Acha sehemu zote za manufaa wazi ili haki zibaki bila idhini. Kupendekeza nyongeza hakuwezeshi ugawaji baada ya kuisha.')}</p>{error && <p role="alert">{text('Use a whole annual TZS amount, 0–365 grace days or blank, and supply both languages for benefits.', 'Tumia kiasi kamili cha TZS kwa mwaka, siku 0–365 au wazi, na lugha zote mbili kwa manufaa.')}</p>}<div className="membership-editor-actions"><Button type="submit" disabled={busy || !!draft && draft.version !== currentVersion}>{text('Review draft', 'Kagua rasimu')}</Button><Button kind="secondary" onClick={onClose}>{text('Cancel', 'Ghairi')}</Button></div></form>
    {preview && <ConfirmDialog title={text(`Save ${plan.code} annual proposal · TZS ${preview.annual_price_minor / 100}`, `Hifadhi pendekezo la mwaka ${plan.code} · TZS ${preview.annual_price_minor / 100}`)} version={draft?.version ?? plan.version} currentVersion={currentVersion} canConfirm={!busy} onCancel={() => setPreview(null)} onConfirm={async command => { await saveProposal(draft?.id ?? null, preview, command, command.idempotencyKey); await onSaved(); }}/ >}
  </Panel>;
}

function ProposalActionDialog({ selection, currentVersion, busy, onClose, onSaved }: { selection: Action; currentVersion: number; busy: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const { text } = useMembershipCopy(); const { session } = useStaffSession(); const { record, action, decision } = selection;
  const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [failed, setFailed] = useState(false); const inFlight = useRef(false);
  const permission = action === 'review' ? 'plans.approve' : 'plans.manage'; const title = action === 'submit' ? text('Submit annual proposal for independent review', 'Wasilisha pendekezo la mwaka kwa ukaguzi huru') : action === 'publish' ? text('Publish approved annual terms', 'Chapisha masharti ya mwaka yaliyoidhinishwa') : decision === 'approve' ? text('Approve annual proposal', 'Idhinisha pendekezo la mwaka') : text('Reject annual proposal', 'Kataa pendekezo la mwaka');
  const valid = currentVersion === record.version && !busy && !!session?.permissions.includes(permission) && (action !== 'review' || session.staff_id !== record.requested_by);
  const execute = async (values: ConfirmedCommand) => { if (!valid || inFlight.current) throw new Error('stale'); inFlight.current = true; try { await actOnProposal(record, action, values, values.idempotencyKey, decision); await onSaved(); } finally { inFlight.current = false; } };
  if (failed) return <Panel title={text('Proposal action was not confirmed', 'Hatua ya pendekezo haijathibitishwa')}><p role="alert">{text('Reload current records before retrying. The same request key is retained for a safe retry.', 'Pakia rekodi za sasa kabla ya kujaribu tena. Ufunguo uleule wa ombi umehifadhiwa kwa kurudia salama.')}</p><div className="membership-editor-actions"><Button disabled={!valid} onClick={() => setFailed(false)}>{text('Verify and retry', 'Thibitisha na ujaribu tena')}</Button><Button kind="secondary" onClick={onClose}>{text('Close', 'Funga')}</Button></div></Panel>;
  if (command) return <CriticalActionDialog action={permission} actionLabel={title} contextKey={`membership-plan:${record.id}:${record.version}:${action}:${decision}`} onCancel={onClose} onVerified={() => { void execute(command).catch(() => setFailed(true)); }}/>;
  return <ConfirmDialog title={`${title} · ${record.code} #${record.id}`} version={record.version} currentVersion={currentVersion} canConfirm={valid} onCancel={onClose} onConfirm={async values => { if (action === 'submit') await execute(values); else setCommand(values); }}/ >;
}
