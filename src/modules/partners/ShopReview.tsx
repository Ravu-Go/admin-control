import { ActionToast } from '../../design/ActionToast';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { loadShop, reviewShop, type ConsoleShop } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { DeleteShopButton } from './DeleteShopButton';
import { Blockers, LocationsPanel, RegistrationPanel } from './BusinessPanels';
import { TestingApprovalForm, TestingApprovalNote } from './TestingApproval';
import { Failure } from './PartnersScreen';
import { blockerLabel, failureMessage, statusLabel, statusTone, useCopy, useExpiry } from './partner-copy';
import './Partners.css';

type Decision = 'approve' | 'reject' | 'suspend';

export function ShopReviewScreen() {
  const { shopId = '' } = useParams();
  const { session } = useStaffSession();
  const { text } = useCopy();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [notice, setNotice] = useState('');
  const result = useQuery({ queryKey: ['shop', shopId], queryFn: ({ signal }) => loadShop(shopId, signal), retry: false });
  useExpiry(result.error);
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const shop = result.data;
  const saved = async (updated: ConsoleShop) => {
    client.setQueryData(['shop', shopId], updated); await client.invalidateQueries({ queryKey: ['shops'] });
    setNotice(text('Decision recorded.', 'Uamuzi umerekodiwa.'));
  };
  const canApprove = !!session?.permissions.includes('marketplace.approve') && shop.status !== 'archived';
  return <div className="partners-screen">
    <PageHeader title={`${shop.name} · ${text('Merchant shop', 'Duka la mfanyabiashara')}`} subtitle={`${shop.business_category} · ${shop.contact_masked} · ${shop.address} · ${shop.area_code}`}
      above={<Breadcrumbs items={[{ label: text('Partners and offers', 'Washirika na ofa'), to: '/partners' }, { label: text('Merchant shops', 'Maduka ya wafanyabiashara'), to: '/partners?view=shops' }, { label: shop.name }]}/>}
      meta={<StatusBadge status={statusTone(shop.status)} label={shop.status === 'pending' ? text('Awaiting review', 'Inasubiri ukaguzi') : statusLabel(shop.status, text)}/>}/>
    {notice && <ActionToast message={notice}/>}
    <div className="partner-record-grid">
      <div className="partner-column">
        <RegistrationPanel record={shop} kind="shops" recordId={shop.id} version={shop.version}/>
        <LocationsPanel locations={shop.locations}/>
      </div>
      <div className="partner-column">
        <Panel title={text('Shop review', 'Ukaguzi wa duka')} description={text('Merchants edit their shop in the app; any change returns it to review.', 'Wafanyabiashara huhariri duka kwenye programu; mabadiliko yoyote hurudisha ukaguzini.')}>
          <Blockers title={text('Required before approval', 'Inahitajika kabla ya kuidhinisha')} done={shop.status === 'approved' ? text('Approved', 'Imeidhinishwa') : text('Ready to approve', 'Tayari kuidhinishwa')}
            items={shop.approval_blockers.map(item => blockerLabel(item, text))}/>
          {shop.review_reason && <p><strong>{text('Last decision', 'Uamuzi wa mwisho')}:</strong> {shop.review_reason}</p>}
          {shop.testing_approval === 'active' && <TestingApprovalNote/>}
          {canApprove && shop.testing_approval === 'available' && <TestingApprovalForm key={`testing-${shop.version}`} label={text('Approve for testing', 'Idhinisha kwa majaribio')}
            run={key => reviewShop(shop.id, { version: shop.version, confirmed: true, reason: 'testing', decision: 'approve', evidence: null, testing: true }, key)}
            onSaved={saved}/>}
          {canApprove ? <ReviewForm key={shop.version} shop={shop} onSaved={saved}/> : <p>{text('You can view this shop but not review it.', 'Unaweza kuona duka hili lakini si kulikagua.')}</p>}
        </Panel>
        <DeleteShopButton shop={shop} busy={result.isFetching} onDeleted={message => {
          client.removeQueries({ queryKey: ['shop', shopId] });
          void client.invalidateQueries({ queryKey: ['shops'] });
          void client.invalidateQueries({ queryKey: ['partners'] });
          navigate('/partners?view=shops', { replace: true, state: { notice: message } });
        }}/>
      </div>
    </div>
  </div>;
}

function ReviewForm({ shop, onSaved }: { shop: ConsoleShop; onSaved: (shop: ConsoleShop) => Promise<void> }) {
  const { text } = useCopy();
  const { clear, session } = useStaffSession();
  const [decision, setDecision] = useState<Decision>(shop.approval_blockers.length ? 'reject' : 'approve');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const command = useRef<{ json: string; key: string } | null>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!(session?.is_super_admin && decision === 'approve') && reason.trim().length < 10) { setError(text('Enter a reason of at least 10 characters.', 'Weka sababu ya angalau herufi 10.')); return; }
    if (decision === 'approve' && evidence.trim().length < 10) { setError(text('Describe the evidence checked (at least 10 characters).', 'Eleza ushahidi uliokaguliwa (angalau herufi 10).')); return; }
    if (!confirmed) { setError(text('Confirm before continuing.', 'Thibitisha kabla ya kuendelea.')); return; }
    const payload = { version: shop.version, confirmed: true as const, reason: reason.trim(), decision, evidence: evidence.trim() || null };
    const json = JSON.stringify(payload);
    if (command.current?.json !== json) command.current = { json, key: crypto.randomUUID() };
    setBusy(true); setError('');
    try { await onSaved(await reviewShop(shop.id, payload, command.current.key)); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    } finally { setBusy(false); }
  };
  const labels: Record<Decision, string> = { approve: text('Approve', 'Idhinisha'), reject: text('Reject', 'Kataa'), suspend: text('Suspend', 'Simamisha') };
  return <form className="partner-step" noValidate onSubmit={event => void submit(event)} aria-label={text('Shop decision', 'Uamuzi wa duka')}>
    <fieldset><legend>{text('Decision', 'Uamuzi')}</legend>
      {(['approve', 'reject', 'suspend'] as const).map(value => <label key={value} className="partner-check">
        <input type="radio" name="shop-decision" checked={decision === value} disabled={value === 'approve' && shop.approval_blockers.length > 0} onChange={() => setDecision(value)}/>{labels[value]}</label>)}
    </fieldset>
    {decision === 'approve' && <label htmlFor="shop-evidence">{text('Evidence checked · kept private', 'Ushahidi uliokaguliwa · ni siri')}<textarea id="shop-evidence" value={evidence} onChange={event => setEvidence(event.target.value)} maxLength={4000}/></label>}
    <label htmlFor="shop-reason">{session?.is_super_admin && decision === 'approve' ? text('Note · optional and audited', 'Maelezo · hiari na yanarekodiwa') : text('Reason · shown to the merchant and audited', 'Sababu · huonyeshwa kwa mfanyabiashara na hukaguliwa')}<textarea id="shop-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={2000}/></label>
    <label className="partner-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>{text('I confirm this decision.', 'Nathibitisha uamuzi huu.')}</label>
    {error && <p role="alert">{error}</p>}
    <Button type="submit" kind={decision === 'approve' ? 'primary' : 'danger'} disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : `${labels[decision]} ${text('shop', 'duka')}`}</Button>
  </form>;
}
