import { ActionToast } from '../../design/ActionToast';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadRedemption, decideRedemption, readRedemptionReceipt, redemptionKey, type RedemptionReview as Review, type RedemptionDecision } from '../../api/redemption-review';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, ConfirmDialog, Panel, StatusBadge, type ConfirmedCommand, Hint } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { DataTable } from '../../design/DataTable';
import { Failure } from './PartnersScreen';
import { useCopy, useExpiry, failureMessage, eatDate, type Text } from './partner-copy';
import './Partners.css';
import './RedemptionReview.css';

const PdfEvidence = lazy(() => import('../verification/PdfEvidence'));
const money = (minor: number | null, text: Text) => { if (minor === null) return text('Not recorded', 'Haijawekwa'); const value = BigInt(minor); const cents = value % 100n; return `TZS ${(value / 100n).toLocaleString('en-GB')}${cents ? '.' + String(cents).padStart(2, '0') : ''}`; };
const label = (status: Review['status'], text: Text) => ({ pending: text('Awaiting review', 'Inasubiri ukaguzi'), disputed: text('Disputed', 'Inabishaniwa'), confirmed: text('Confirmed', 'Imethibitishwa'), rejected: text('Rejected', 'Imekataliwa') })[status];
type Action = 'evidence' | RedemptionDecision;

export function RedemptionReviewScreen() {
  const { redemptionId = '' } = useParams(); const client = useQueryClient(); const { clear } = useStaffSession();
  const [denied, setDenied] = useState(false);
  const deny = (status: number) => { if ([401, 419].includes(status)) clear(); setDenied(true); client.removeQueries({ queryKey: redemptionKey(redemptionId) }); };
  const query = useQuery({ queryKey: redemptionKey(redemptionId), queryFn: async ({ signal }) => { try { return await loadRedemption(redemptionId, signal); } catch (error) { if (error instanceof StaffAuthError && [401, 403, 419].includes(error.status)) deny(error.status); throw error; } }, enabled: !denied, retry: false, gcTime: 0, refetchInterval: 30_000 });
  useExpiry(query.error);
  if (denied || query.isError && !query.data) return <Failure error={denied ? new StaffAuthError(403, 'forbidden') : query.error} retry={() => { setDenied(false); void query.refetch(); }}/>;
  if (!query.data) return <LoadingState previousTimestamp={null}/>;
  const row = query.data.data;
  return <ReviewRecord key={row.id} row={row} unavailable={query.isError || query.isFetching} error={query.error} onReload={() => { void query.refetch(); }} onDenied={deny} onSaved={async () => {
    await client.invalidateQueries({ queryKey: redemptionKey(redemptionId) }); await client.invalidateQueries({ queryKey: ['redemptions'] }); await client.invalidateQueries({ queryKey: ['offers'] });
  }}/>;
}

function ReviewRecord({ row, unavailable, error, onReload, onDenied, onSaved }: { row: Review; unavailable: boolean; error: unknown; onReload: () => void; onDenied: (status: number) => void; onSaved: () => Promise<void> }) {
  const { text, sw } = useCopy(); const { session } = useStaffSession();
  const [opened, setOpened] = useState({ version: row.version, hash: row.request_hash });
  const [action, setAction] = useState<Action | null>(null); const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState<{ blob: Blob; viewId: string; url: string; deadline: number; hash: string } | null>(null);
  const active = useRef(true); const receiptRequest = useRef<AbortController | null>(null); const privateUrl = useRef<string | null>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; receiptRequest.current?.abort(); if (privateUrl.current) URL.revokeObjectURL(privateUrl.current); }; }, []);
  const [ready, setReady] = useState(false); const [receiptError, setReceiptError] = useState('');
  const stale = row.version !== opened.version || row.request_hash !== opened.hash;
  const safe = !stale && !unavailable;
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => { setReceipt(null); setReady(false); }, Math.max(0, receipt.deadline - Date.now()));
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(receipt.url); };
  }, [receipt]);
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => { setReady(false); setReceiptError('preview_failed'); }, []);
  const currentReceipt = receipt && receipt.hash === row.request_hash ? receipt : null;
  const canConfirm = safe && row.can_confirm && ready && !!currentReceipt;
  const history: ColumnDef<Review['history'][number]>[] = [
    { accessorKey: 'id', header: text('Decision', 'Uamuzi'), cell: ({ row }) => `#${row.original.id}` },
    { id: 'status', header: text('Outcome', 'Matokeo'), cell: ({ row }) => label(row.original.decision, text) },
    { id: 'reviewer', header: text('Reviewer', 'Mkaguzi'), cell: ({ row }) => `#${row.original.reviewed_by}` },
    { id: 'at', header: text('Recorded · EAT', 'Imerekodiwa · EAT'), cell: ({ row }) => new Intl.DateTimeFormat(sw ? 'sw-TZ' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Dar_es_Salaam' }).format(Date.parse(row.original.created_at)) },
    { id: 'reason', header: text('Reason', 'Sababu'), cell: () => text('Recorded in audit', 'Imerekodiwa kwenye ukaguzi') },
  ];
  const titles: Record<Action, string> = { evidence: text('Open private receipt for review', 'Fungua risiti ya faragha kwa ukaguzi'), confirmed: text('Confirm the recorded saving', 'Thibitisha akiba iliyorekodiwa'), rejected: text('Reject this claim', 'Kataa dai hili'), disputed: text('Flag this claim as disputed', 'Weka dai hili kuwa linabishaniwa') };
  const valid = safe && (action === 'evidence' ? row.can_view_evidence : action === 'confirmed' ? canConfirm : row.can_review);
  const execute = async (command: ConfirmedCommand) => {
    try {
      if (action === 'evidence') {
        const controller = new AbortController(); receiptRequest.current?.abort(); receiptRequest.current = controller;
        const receiptPath = window.location.pathname;
        const result = await readRedemptionReceipt(row, command, controller.signal);
        // Route transitions can update the URL before React unmounts this screen.
        if (!active.current || controller.signal.aborted || window.location.pathname !== receiptPath) return;
        const url = URL.createObjectURL(result.blob); privateUrl.current = url;
        const deadline = Math.min(Date.now() + 4 * 60_000, Date.parse(session?.session_expires_at ?? ''), Date.parse(session?.idle_expires_at ?? ''));
        setReceipt({ ...result, url, deadline, hash: row.request_hash }); setReady(false); setReceiptError(''); setAction(null);
      } else {
        const result = await decideRedemption(row, action as RedemptionDecision, currentReceipt?.viewId ?? null, command);
        await onSaved(); if (!active.current) return;
        setReceipt(null); setReady(false); setAction(null); setNotice(text('Decision recorded. No payment or wallet credit was made.', 'Uamuzi umerekodiwa. Hakuna malipo au salio la pochi lililotolewa.')); setOpened({ version: result.data.version, hash: result.data.request_hash });
      }
    } catch (failure) { if (!active.current) return; if (failure instanceof StaffAuthError && [401, 403, 419].includes(failure.status)) onDenied(failure.status); throw failure; }
  };
  return <div className="partners-screen redemption-review">
    <PageHeader title={`${text('Redemption', 'Matumizi')} #${row.id}`} subtitle={row.partner_name}
      above={<Link to={`/partners/${encodeURIComponent(row.partner_id)}/offers?view=redemptions`}>← {text('Partner redemptions', 'Matumizi ya mshirika')}</Link>}
      meta={<StatusBadge status={row.status === 'confirmed' ? 'success' : row.status === 'rejected' || row.status === 'disputed' ? 'danger' : 'pending'} label={label(row.status, text)}/>}
      action={<Button kind="secondary" disabled={unavailable || !!action} onClick={onReload}>{text('Reload', 'Pakia upya')}</Button>}/>
    {notice && <ActionToast message={notice}/>}
    {!!error && <Failure error={error} retry={onReload}/>}
    {stale && <Panel title={text('Claim or receipt changed', 'Dai au risiti imebadilika')}><p role="alert">{text('Decisions are blocked. Reopen the claim and its current receipt before continuing.', 'Maamuzi yamezuiwa. Fungua dai na risiti yake ya sasa kabla ya kuendelea.')}</p><Link to={`/partners/redemptions/${encodeURIComponent(row.id)}`} reloadDocument>{text('Reopen current claim', 'Fungua dai la sasa')}</Link></Panel>}
    <div className="redemption-review-grid">
      <Panel title={text('Claim and receipt', 'Dai na risiti')} showDescription description={`${text('Member', 'Mwanachama')} #${row.member_id} · ${row.created_at ? eatDate(row.created_at) : text('Date not recorded', 'Tarehe haijarekodiwa')}`}>
        <dl className="redemption-amounts"><div><dt>{text('Quoted · claimed', 'Bei iliyodaiwa')}</dt><dd>{money(row.quoted_amount_minor, text)}</dd></div><div><dt>{text('Paid · claimed', 'Malipo yaliyodaiwa')}</dt><dd>{money(row.paid_amount_minor, text)}</dd></div><div><dt>{text('Claimed saving', 'Akiba iliyodaiwa')}</dt><dd>{money(row.claimed_saving_minor, text)}</dd></div></dl>
        <details className="redemption-terms"><summary>{text('Issued offer terms', 'Masharti ya ofa iliyotolewa')}</summary><strong>{row.offer_title[sw ? 'sw' : 'en'] || text('Title not recorded', 'Kichwa hakijarekodiwa')}</strong><p>{row.offer_terms[sw ? 'sw' : 'en'] || text('Terms not recorded', 'Masharti hayajarekodiwa')}</p></details>
        {!row.evidence.available ? <p>{text('A verified receipt is unavailable. This saving cannot be confirmed.', 'Risiti iliyothibitishwa haipatikani. Akiba hii haiwezi kuthibitishwa.')}</p> : row.can_view_evidence ? <div className="redemption-receipt-controls"><p>{text('Opening the receipt requires a purpose and a fresh password check. Access is audited.', 'Kufungua risiti kunahitaji sababu na uhakiki mpya wa nenosiri. Ufikiaji unarekodiwa kwenye ukaguzi.')}</p><Button kind="secondary" disabled={!safe || !!action} onClick={() => setAction('evidence')}>{currentReceipt ? text('Open receipt again…', 'Fungua risiti tena…') : text('Open private receipt…', 'Fungua risiti ya faragha…')}</Button></div> : <p>{text('Receipt access requires the personal-data disclosure permission.', 'Ufikiaji wa risiti unahitaji ruhusa ya kufichua taarifa binafsi.')}</p>}
        {currentReceipt && !stale && <div className="redemption-receipt">
          <div className="redemption-receipt-toolbar"><strong>{text('Private receipt', 'Risiti ya faragha')}</strong><Button kind="ghost" onClick={() => { setReceipt(null); setReady(false); }}>{text('Close receipt', 'Funga risiti')}</Button></div>
          {currentReceipt.blob.type === 'application/pdf' ? <Suspense fallback={<p role="status">{text('Loading receipt…', 'Inapakia risiti…')}</p>}><PdfEvidence blob={currentReceipt.blob} id={currentReceipt.viewId} label={text('Receipt page', 'Ukurasa wa risiti')} loadingLabel={text('Rendering receipt…', 'Inaonyesha risiti…')} onReady={onReady} onError={onError}/></Suspense>
            : <img src={currentReceipt.url} alt={text('Private redemption receipt', 'Risiti ya faragha ya matumizi')} onLoad={event => { const image = event.currentTarget; if (image.naturalWidth * image.naturalHeight > 16_000_000) onError(); else onReady(); }} onError={onError}/>}
          {receiptError && <p role="alert">{text('The receipt preview could not be verified. Reopen it before confirming.', 'Hakiki ya risiti haikuweza kuthibitishwa. Ifungue tena kabla ya kuthibitisha.')}</p>}
          <small>{text('Receipt access expires shortly. Reopen it if confirmation expires.', 'Ufikiaji wa risiti unaisha muda mfupi. Ifungue tena ikiwa uthibitisho umeisha.')}</small>
        </div>}
      </Panel>
      <Panel title={text('Review decision', 'Uamuzi wa ukaguzi')} description={text('Only confirmed claims count toward savings', 'Madai yaliyothibitishwa pekee huhesabiwa kwenye akiba')}>
        <p className="redemption-confirmed"><span>{text('Confirmed saving', 'Akiba iliyothibitishwa')}</span><strong>{row.confirmed_saving_minor === null ? text('Not counted', 'Haihesabiwi') : money(row.confirmed_saving_minor, text)}</strong></p>
        {row.confirm_blockers.length > 0 && <ul className="redemption-blockers">{row.confirm_blockers.map(value => <li key={value}>{value === 'verified_receipt_required' ? text('Openable, verified receipt required.', 'Risiti inayofunguka na iliyothibitishwa inahitajika.') : value === 'inconsistent_claim_amounts' ? text('The recorded amounts do not reconcile. Flag a dispute or reject the claim.', 'Kiasi kilichorekodiwa hakilingani. Weka mgogoro au kataa dai.') : text('Approved partner evidence changed. Resolve it before confirmation.', 'Ushahidi ulioidhinishwa wa mshirika umebadilika. Tatua kabla ya uthibitisho.')}</li>)}</ul>}
        {row.can_review ? <><p>{text('Check the original receipt and the exact claimed amounts. Confirmation records savings; it does not issue a payment or wallet credit.', 'Kagua risiti ya asili na kiasi halisi kilichodaiwa. Uthibitisho hurekodi akiba; hautoi malipo au salio la pochi.')}</p><div className="redemption-decisions">
          <Button disabled={!canConfirm || !!action} onClick={() => setAction('confirmed')}>{text('Confirm saving…', 'Thibitisha akiba…')} {money(row.claimed_saving_minor, text)}</Button>
          <Button kind="secondary" disabled={!safe || !!action} onClick={() => setAction('disputed')}>{text('Flag dispute…', 'Weka mgogoro…')}</Button>
          <Button kind="danger" disabled={!safe || !!action} onClick={() => setAction('rejected')}>{text('Reject claim…', 'Kataa dai…')}</Button>
        </div><Hint>{text('Your reason is visible on the member’s claim record. A reason, confirmation and fresh password are required. You cannot review your own claim.', 'Sababu yako inaonekana kwenye rekodi ya dai la mwanachama. Sababu, ridhaa na uhakiki mpya wa nenosiri vinahitajika. Huwezi kukagua dai lako mwenyewe.')}</Hint></> : <p>{['confirmed', 'rejected'].includes(row.status) ? text('This decision is final. Its receipt, claimed amounts and review history are retained.', 'Uamuzi huu ni wa mwisho. Risiti, kiasi kilichodaiwa na historia ya ukaguzi vinahifadhiwa.') : text('An independent authorized reviewer must decide this claim.', 'Mkaguzi huru aliyeidhinishwa lazima aamue dai hili.')}</p>}
      </Panel>
    </div>
    <Panel title={text('Decision history', 'Historia ya maamuzi')} description={text('Up to 50 most recent decisions', 'Hadi maamuzi 50 ya hivi karibuni')}><DataTable rows={row.history} columns={history} filterable={false} externalPagination previousTimestamp={null} emptyMessage={text('No receipt-review decisions recorded.', 'Hakuna maamuzi ya ukaguzi wa risiti yaliyorekodiwa.')} scrollLabel={text('Redemption decision history table', 'Jedwali la historia ya maamuzi ya matumizi')}/></Panel>
    {action && <ReceiptAction key={action} title={titles[action]} action={action === 'evidence' ? 'pii.disclose' : 'marketplace.approve'} version={opened.version} currentVersion={row.version} contextKey={JSON.stringify([row.id, opened.hash, action, currentReceipt?.viewId])} valid={valid} onCancel={() => setAction(null)} execute={execute} evidence={action === 'evidence'} destructive={action === 'rejected'}/>}
  </div>;
}

function ReceiptAction({ title, action, version, currentVersion, contextKey, valid, onCancel, execute, evidence, destructive }: {
  title: string; action: 'pii.disclose' | 'marketplace.approve'; version: number; currentVersion: number; contextKey: string; valid: boolean; onCancel: () => void; execute: (command: ConfirmedCommand) => Promise<void>; evidence: boolean; destructive: boolean;
}) {
  const { text } = useCopy(); const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [error, setError] = useState(''); const inFlight = useRef(false); const [busy, setBusy] = useState(false);
  if (busy) return <p role="status">{text('Recording protected action…', 'Inarekodi hatua iliyolindwa…')}</p>;
  if (error) return <Panel title={text('Action was not confirmed', 'Hatua haijathibitishwa')}><p role="alert">{error}</p><Button disabled={!valid || version !== currentVersion} onClick={() => setError('')}>{text('Verify and retry', 'Thibitisha na ujaribu tena')}</Button><Button kind="secondary" onClick={onCancel}>{text('Close', 'Funga')}</Button></Panel>;
  if (command) return <CriticalActionDialog action={action} actionLabel={title} contextKey={contextKey} onCancel={onCancel} onVerified={() => {
    if (inFlight.current) return; if (!valid || version !== currentVersion) { setError(text('The claim or receipt changed. Reload and open the current receipt before retrying.', 'Dai au risiti imebadilika. Pakia na ufungue risiti ya sasa kabla ya kurudia.')); return; } inFlight.current = true; setBusy(true);
    void execute(command).catch(failure => setError(failureMessage(failure, text))).finally(() => { inFlight.current = false; setBusy(false); });
  }}/>;
  return <ConfirmDialog title={title} confirmKind={destructive ? 'danger' : 'primary'} version={version} currentVersion={currentVersion} canConfirm={valid} reasonLimit={evidence ? 500 : 2000} onCancel={onCancel} onConfirm={async value => setCommand(value)}/>;
}
