import { ActionToast } from '../../design/ActionToast';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useStaffSession } from '../../app/StaffSession';
import type { Programme } from '../../api/referrals';
import { loadRewardRequest, loadRewardRequests, requestReward, reviewReward, rewardKeys, rewardStatuses, type RewardAudience, type RewardRequest, type RewardStatus } from '../../api/rewards';
import { Button, Panel, StatusBadge, Hint } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { Select } from '../../design/Select';
import { RowActions } from '../../design/RowActions';
import { Pager } from '../administration/ListToolbar';
import { ProtectedPaymentAction, date, money, useCopy, useExpiry } from '../payments/PaymentsScreen';
import './Referrals.css';
import './ReferralInvestigation.css';
import './RewardApprovals.css';

/** A27 Reward approval and financial safeguards. A request never credits anything; only a different reviewer's approval does. */
type Text = (en: string, sw: string) => string;
const queryOptions = { retry: false, refetchInterval: 30_000, gcTime: 0 } as const;

function Failure({ retry }: { retry: () => void }) { const { text } = useCopy(); return <Panel title={text('Reward data unavailable', 'Taarifa za zawadi hazipatikani')}><p role="alert">{text('Check your access and connection, then reload current records.', 'Hakiki ruhusa na muunganisho, kisha pakia rekodi za sasa.')}</p><Button kind="secondary" onClick={retry}>{text('Reload', 'Pakia tena')}</Button></Panel>; }

export function RewardStatusBadge({ status }: { status: RewardStatus }) {
  const { text } = useCopy();
  const labels: Record<RewardStatus, [string, string]> = { pending: ['Awaiting approval', 'Inasubiri idhini'], approved: ['Approved · not credited', 'Imeidhinishwa · haijawekwa'], rejected: ['Rejected', 'Imekataliwa'], credited: ['Credited', 'Imewekwa'], reversed: ['Reversed', 'Imerejeshwa'] };
  return <StatusBadge status={status === 'credited' ? 'success' : status === 'rejected' ? 'danger' : status === 'pending' || status === 'approved' ? 'pending' : 'neutral'} label={text(...labels[status])}/>;
}

export function blockerLabel(code: string, text: Text) {
  const labels: Record<string, [string, string]> = {
    qualified_referral_required: ['The referral is not confirmed as qualified.', 'Mwaliko haujathibitishwa kustahiki.'],
    recorded_attribution_required: ['The invitation is blocked or disputed.', 'Mwaliko umezuiwa au unabishaniwa.'],
    active_participants_required: ['The referrer or invitee account is not active.', 'Akaunti ya mwalikaji au mwalikwa haiko hai.'],
    existing_reward_entry: ['A reward entry already exists for this referral.', 'Ingizo la zawadi tayari lipo kwa mwaliko huu.'],
    published_credit_programme_required: ['No published, independently approved credit programme applies.', 'Hakuna mpango wa salio uliochapishwa na kuidhinishwa kwa kujitegemea.'],
    programme_not_in_effect: ['The programme is not in effect today.', 'Mpango haufanyi kazi leo.'],
    referral_programme_mismatch: ['The referral belongs to a different programme version.', 'Mwaliko ni wa toleo jingine la mpango.'],
    programme_audience_mismatch: ['The programme does not cover this invitee type.', 'Mpango haujumuishi aina hii ya mwalikwa.'],
    referrer_reward_limit_reached: ['The referrer has reached the programme reward limit.', 'Mwalikaji amefikia kikomo cha zawadi cha mpango.'],
  };
  return labels[code] ? text(...labels[code]) : text('Another safeguard blocks this reward.', 'Kinga nyingine inazuia zawadi hii.');
}

function useColumns(): ColumnDef<RewardRequest>[] {
  const { text, locale } = useCopy();
  return [
    { id: 'case', header: text('Case / referrer', 'Kesi / mwalikaji'), cell: ({ row }) => <strong>{row.original.referral_reference} / {row.original.referrer.display_name}</strong> },
    { id: 'amount', header: text('Amount', 'Kiasi'), cell: ({ row }) => money(row.original.amount.amount_minor, locale, '—') },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => <RewardStatusBadge status={row.original.status}/> },
    { id: 'requested', header: text('Requested', 'Iliombwa'), cell: ({ row }) => date(row.original.created_at, locale) },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[{ label: text('Open request', 'Fungua ombi'), icon: 'eye', to: `/referrals/rewards/${row.original.id}`, name: text(`Open reward request for ${row.original.referral_reference}`, `Fungua ombi la zawadi la ${row.original.referral_reference}`) }]}/> },
  ];
}

/** Reward approvals tab of Refer & Earn. Filters live in component state; the queue refreshes every 30 seconds. */
export function RewardQueue() {
  const { text } = useCopy(); const columns = useColumns();
  const [status, setStatus] = useState<RewardStatus | 'all'>('pending'), [audience, setAudience] = useState<RewardAudience>('all'), [page, setPage] = useState(1);
  const list = useQuery({ queryKey: rewardKeys.list(status, audience, page), queryFn: ({ signal }) => loadRewardRequests(status, audience, page, signal), ...queryOptions });
  useExpiry(list.error);
  const statusLabels: Record<RewardStatus, string> = { pending: text('Awaiting approval', 'Inasubiri idhini'), approved: text('Approved, not credited', 'Imeidhinishwa, haijawekwa'), rejected: text('Rejected', 'Imekataliwa'), credited: text('Credited', 'Imewekwa'), reversed: text('Reversed', 'Imerejeshwa') };
  return <>
    <div className="referral-filters reward-filters">
      <label>{text('Request status', 'Hali ya ombi')}<Select density="compact" value={status} onChange={e => { setStatus(e.target.value as RewardStatus | 'all'); setPage(1); }}><option value="all">{text('All requests', 'Maombi yote')}</option>{rewardStatuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}</Select></label>
      <label>{text('Referral audience', 'Walengwa wa mwaliko')}<Select density="compact" value={audience} onChange={e => { setAudience(e.target.value as RewardAudience); setPage(1); }}><option value="all">{text('Clients and drivers', 'Wateja na madereva')}</option><option value="clients">{text('Clients', 'Wateja')}</option><option value="drivers">{text('Drivers', 'Madereva')}</option></Select></label>
      <p className="referral-caption" role="status">{list.isFetching ? text('Refreshing current requests…', 'Inapakia maombi ya sasa…') : text('Refreshes every 30 seconds', 'Hupakia kila sekunde 30')}</p>
    </div>
    {list.isError ? <Failure retry={() => void list.refetch()}/> : list.isPending ? <LoadingState previousTimestamp={null}/> : <Panel title={text('Reward approvals', 'Idhini za zawadi')} className="referral-table">
      <Hint>{text('Each request is checked by a second person. Only that approval adds a credit to the reward ledger.', 'Kila ombi hukaguliwa na mtu wa pili. Idhini hiyo pekee ndiyo huongeza salio kwenye daftari la zawadi.')}</Hint>
      <DataTable rows={list.data.data} columns={columns.map(c => ({ ...c, enableSorting: false }))} externalPagination pagination={list.data.meta.pagination} filterable={false} loading={list.isFetching} previousTimestamp={null} scrollLabel={text('Reward requests table', 'Jedwali la maombi ya zawadi')} emptyMessage={text('No reward requests match this selection. Requests start from a qualified referral.', 'Hakuna maombi ya zawadi yanayolingana. Maombi huanzia kwenye mwaliko uliostahiki.')}/>
    </Panel>}
    {list.data && list.data.meta.pagination.last_page > 1 && <Pager page={page} last={list.data.meta.pagination.last_page} onPage={setPage} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/>}
  </>;
}

export function RewardRequestRecord() {
  const { rewardId = '' } = useParams(); return <Record key={rewardId} id={rewardId}/>;
}
function Record({ id }: { id: string }) {
  const { text, locale } = useCopy(); const { session } = useStaffSession(); const cache = useQueryClient();
  const result = useQuery({ queryKey: rewardKeys.detail(id), queryFn: ({ signal }) => loadRewardRequest(id, signal), ...queryOptions });
  const [action, setAction] = useState<'approve' | 'reject' | null>(null), [notice, setNotice] = useState('');
  useExpiry(result.error);
  if (result.isError) return <Failure retry={() => void result.refetch()}/>;
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  const reward = result.data; const own = reward.requested_by === session?.staff_id; const ready = !result.isFetching;
  const reviewer = session?.permissions.includes('rewards.approve') ?? false;
  return <div className="referrals-screen reward-record">
    <PageHeader title={text(`Reward request for ${reward.referral_reference}`, `Ombi la zawadi la ${reward.referral_reference}`)} subtitle={text('Reward approval and financial safeguards', 'Idhini ya zawadi na kinga za kifedha')} above={<Breadcrumbs items={[{ label: text('Refer and earn', 'Alika na upate'), to: '/referrals?view=rewards' }, { label: reward.referral_reference }]}/>}/>
    <div className="referral-investigation-status"><RewardStatusBadge status={reward.status}/><Button kind="secondary" disabled={result.isFetching} onClick={() => void result.refetch()}>{text('Reload request', 'Pakia ombi tena')}</Button></div>
    {notice && <ActionToast message={notice}/>}
    <div className="referral-investigation-grid">
      <Panel title={text('Requested reward', 'Zawadi iliyoombwa')}>
        <dl className="referral-investigation-facts">
          <dt>{text('Referral', 'Mwaliko')}</dt><dd><Link to={`/referrals/${reward.referral_id}`}>{reward.referral_reference}</Link></dd>
          <dt>{text('Referrer credited', 'Mwalikaji atakayewekewa')}</dt><dd>{reward.referrer.display_name}</dd>
          <dt>{text('Amount', 'Kiasi')}</dt><dd><strong>{money(reward.amount.amount_minor, locale, '—')}</strong> · {text('from the approved programme terms', 'kutoka masharti ya mpango yaliyoidhinishwa')}</dd>
          <dt>{text('Programme version', 'Toleo la mpango')}</dt><dd>{reward.programme_version_id}</dd>
          <dt>{text('Requested', 'Iliombwa')}</dt><dd>{date(reward.created_at, locale)} · {text('staff', 'mfanyakazi')} {reward.requested_by}{own ? text(' (you)', ' (wewe)') : ''}</dd>
          {reward.reason && <><dt>{text('Requester reason', 'Sababu ya muombaji')}</dt><dd>{reward.reason}</dd></>}
          {reward.evidence_ids.length > 0 && <><dt>{text('Evidence bound', 'Ushahidi uliounganishwa')}</dt><dd>{reward.evidence_ids.join(' · ')}</dd></>}
          {reward.approved_by && <><dt>{reward.status === 'rejected' ? text('Rejected by', 'Imekataliwa na') : text('Approved by', 'Imeidhinishwa na')}</dt><dd>{text('staff', 'mfanyakazi')} {reward.approved_by}{reward.reviewed_at ? ` · ${date(reward.reviewed_at, locale)}` : ''}</dd></>}
          {reward.review_reason && <><dt>{text('Reviewer reason', 'Sababu ya mkaguzi')}</dt><dd>{reward.review_reason}</dd></>}
          {reward.ledger_entry_id && <><dt>{text('Ledger entry', 'Ingizo la daftari')}</dt><dd><Link to={`/referrals/${reward.referral_id}`}>{text(`Entry ${reward.ledger_entry_id}`, `Ingizo ${reward.ledger_entry_id}`)}</Link></dd></>}
        </dl>
      </Panel>
      <Panel title={text('Financial safeguards', 'Kinga za kifedha')} className="referral-decision-panel">
        <ul className="reward-safeguards">
          <li>{text('A different person must approve. The requester cannot decide their own request.', 'Mtu mwingine lazima aidhinishe. Muombaji hawezi kuamua ombi lake.')}</li>
          <li>{text('The amount comes only from published, independently approved programme terms.', 'Kiasi kinatoka tu kwenye masharti ya mpango yaliyochapishwa na kuidhinishwa kwa kujitegemea.')}</li>
          <li>{text('Approval adds one credit entry. Earned entries are never changed; a reversal is a separate entry.', 'Idhini huongeza ingizo moja la salio. Maingizo yaliyopatikana hayabadilishwi; marejesho ni ingizo tofauti.')}</li>
          <li>{text('A credit is not a cash payout.', 'Salio si malipo ya fedha taslimu.')}</li>
        </ul>
        {!reward.integrity_valid && reward.status === 'pending' && <p role="alert">{text('The stored request no longer matches its bound terms. It can only be rejected.', 'Ombi lililohifadhiwa halilingani tena na masharti yake. Linaweza kukataliwa tu.')}</p>}
        {reward.integrity_valid && !reward.source_current && reward.status === 'pending' && <p role="alert">{text('The referral, its participants or the programme changed since the request. Approval is blocked; reject it so the requester can request again.', 'Mwaliko, washiriki au mpango vimebadilika tangu ombi. Idhini imezuiwa; likatae ili muombaji aombe tena.')}</p>}
        {reward.blockers.length > 0 && <ul role="alert" className="reward-blockers">{reward.blockers.map(code => <li key={code}>{blockerLabel(code, text)}</li>)}</ul>}
        {reward.status === 'pending' && (reward.can_approve || reward.can_reject ? <div className="referral-decision-actions">
          <Button disabled={!ready || !reward.can_approve} onClick={() => setAction('approve')}>{text('Approve and credit…', 'Idhinisha na uweke salio…')}</Button>
          <Button kind="secondary" disabled={!ready || !reward.can_reject} onClick={() => setAction('reject')}>{text('Reject request…', 'Kataa ombi…')}</Button>
        </div> : <p>{own ? text('You requested this reward. A different authorized reviewer must decide it.', 'Uliomba zawadi hii. Mkaguzi mwingine mwenye ruhusa lazima aiamue.') : reviewer ? text('This request cannot be decided by you right now.', 'Huwezi kuamua ombi hili kwa sasa.') : text('Decisions need reward approval permission.', 'Maamuzi yanahitaji ruhusa ya kuidhinisha zawadi.')}</p>)}
      </Panel>
    </div>
    {action && <ProtectedPaymentAction title={action === 'approve' ? text('Approve and credit reward', 'Idhinisha na uweke zawadi') : text('Reject reward request', 'Kataa ombi la zawadi')} action="rewards.approve" contextKey={JSON.stringify({ id, action, hash: reward.request_hash, version: reward.version })} version={reward.version} currentVersion={reward.version} valid={ready && (action === 'approve' ? reward.can_approve : reward.can_reject)} onCancel={() => setAction(null)}
      execute={async command => { const decided = await reviewReward(reward, action, command, command.idempotencyKey); setAction(null); setNotice(decided.status === 'credited' ? text('Approved. One credit entry was added to the reward ledger.', 'Imeidhinishwa. Ingizo moja la salio limeongezwa kwenye daftari la zawadi.') : text('Rejected. Nothing was credited.', 'Imekataliwa. Hakuna salio lililowekwa.')); await cache.invalidateQueries({ queryKey: ['referrals'] }); }}/>}
  </div>;
}

/** Shown on a referral case to staff who may request rewards. The server re-checks every condition on submit. */
export function RequestRewardPanel({ referralId, referralVersion, qualified, rewardStatus, evidence, programmes }: { referralId: string; referralVersion: number; qualified: boolean; rewardStatus: string; evidence: { id: string; account_id: string }[]; programmes: Programme[] }) {
  const { text, locale } = useCopy(); const cache = useQueryClient();
  const eligible = programmes.filter(item => item.terms_status === 'approved' && item.recorded_status === 'published' && item.reward_amount_minor !== null);
  const [programmeId, setProgrammeId] = useState(''), [open, setOpen] = useState(false), [notice, setNotice] = useState('');
  const programme = eligible.find(item => item.id === programmeId) ?? (eligible.length === 1 ? eligible[0] : undefined);
  const available = qualified && ['not_requested'].includes(rewardStatus);
  const valid = available && programme !== undefined && evidence.length === 2;
  return <Panel title={text('Request reward', 'Omba zawadi')}>
    {notice && <ActionToast message={notice}/>}
    {!qualified ? <p>{text('Rewards can be requested once this referral is confirmed as qualified.', 'Zawadi zinaweza kuombwa mwaliko huu ukishathibitishwa kustahiki.')}</p>
      : !available ? <p>{text('A reward request or entry already exists for this referral.', 'Ombi au ingizo la zawadi tayari lipo kwa mwaliko huu.')} <Link to="/referrals?view=rewards">{text('Open reward approvals', 'Fungua idhini za zawadi')}</Link></p>
      : eligible.length === 0 ? <p>{text('No published, independently approved credit programme is available.', 'Hakuna mpango wa salio uliochapishwa na kuidhinishwa kwa kujitegemea.')}</p>
      : <form onSubmit={event => { event.preventDefault(); if (valid) setOpen(true); }}>
        {eligible.length > 1 && <label>{text('Programme version', 'Toleo la mpango')}<Select value={programmeId} onChange={e => setProgrammeId(e.target.value)}><option value="">{text('Choose a version', 'Chagua toleo')}</option>{eligible.map(item => <option key={item.id} value={item.id}>{text('Version', 'Toleo')} {item.revision}</option>)}</Select></label>}
        {programme && <p>{text('Amount from the approved terms:', 'Kiasi kutoka masharti yaliyoidhinishwa:')} <strong>{money(programme.reward_amount_minor, locale, '—')}</strong></p>}
        <Hint>{text('Both participant records are bound to the request. A different reviewer must approve before anything is credited.', 'Rekodi za washiriki wote zinaunganishwa na ombi. Mkaguzi mwingine lazima aidhinishe kabla salio lolote kuwekwa.')}</Hint>
        <Button type="submit" disabled={!valid}>{text('Request reward…', 'Omba zawadi…')}</Button>
      </form>}
    {open && programme && <ProtectedPaymentAction title={text('Request referral reward', 'Omba zawadi ya mwaliko')} action="rewards.request" contextKey={JSON.stringify({ referralId, programme: programme.id, evidence: evidence.map(item => item.id) })} version={referralVersion} currentVersion={referralVersion} valid={valid} onCancel={() => setOpen(false)}
      execute={async command => { await requestReward(referralId, { programme_version_id: programme.id, amount: { amount_minor: programme.reward_amount_minor ?? 0, currency: 'TZS' }, evidence_ids: evidence.map(item => item.id) }, command, command.idempotencyKey); setOpen(false); setNotice(text('Reward requested. Nothing is credited until a different reviewer approves.', 'Zawadi imeombwa. Hakuna salio linalowekwa hadi mkaguzi mwingine aidhinishe.')); await cache.invalidateQueries({ queryKey: ['referrals'] }); }}/>}
  </Panel>;
}
