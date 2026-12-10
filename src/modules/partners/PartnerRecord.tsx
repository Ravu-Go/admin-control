import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { loadPartner, runPartnerStep, uploadPartnerLicence, type Partner, type PartnerStep } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { LoadingState } from '../../design/States';
import { Blockers, LocationsPanel, RegistrationPanel } from './BusinessPanels';
import { PartnerRecordTabs } from './PartnerRecordTabs';
import { PartnerForm } from './PartnerForm';
import { Failure } from './PartnersScreen';
import { blockerLabel, eatDate, failureMessage, partnerStatusLabel, statusTone, useCopy, useExpiry, type Text } from './partner-copy';
import './Partners.css';

type StepKind = 'verification' | 'copy-en' | 'copy-sw' | 'submit' | 'review' | 'publish';

function availableSteps(partner: Partner, permissions: string[], owner = false): StepKind[] {
  const manage = permissions.includes('marketplace.manage');
  const approve = permissions.includes('marketplace.approve');
  const steps: StepKind[] = [];
  // Deleted (archived) and disabled partners take no workflow steps until reinstated from the directory.
  if (partner.status === 'archived') return steps;
  if (approve && partner.status !== 'published') steps.push('verification');
  for (const review of partner.reviews) if (approve && partner.copy && review.status !== 'approved') steps.push(review.language === 'en' ? 'copy-en' : 'copy-sw');
  if (manage && partner.status === 'draft') steps.push('submit');
  if (approve && partner.status === 'pending') steps.push('review');
  if (approve && (partner.status === 'approved' || owner && ['draft', 'pending'].includes(partner.status) && partner.publish_blockers.length === 0)) steps.push('publish');
  return steps;
}

function stepTitle(step: StepKind, text: Text) {
  return ({
    verification: text('Verify contact and address…', 'Thibitisha mawasiliano na anwani…'), 'copy-en': text('Review English copy…', 'Kagua maandishi ya Kiingereza…'),
    'copy-sw': text('Review Swahili copy…', 'Kagua maandishi ya Kiswahili…'), submit: text('Submit for approval…', 'Wasilisha kwa idhini…'),
    review: text('Review submission…', 'Kagua uwasilishaji…'), publish: text('Publish listing…', 'Chapisha uorodheshaji…'),
  })[step];
}

export function PartnerRecordScreen() {
  const { partnerId = '' } = useParams();
  const { session } = useStaffSession();
  const { text } = useCopy();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [step, setStep] = useState<StepKind | 'licence' | null>(null);
  const [notice, setNotice] = useState('');
  const result = useQuery({ queryKey: ['partner', partnerId], queryFn: ({ signal }) => loadPartner(partnerId, signal), retry: false });
  useExpiry(result.error);
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const partner = result.data;
  const permissions = session?.permissions ?? [];
  const canManage = permissions.includes('marketplace.manage');
  const saved = async (updated: Partner, message: string) => {
    client.setQueryData(['partner', partnerId], updated);
    await client.invalidateQueries({ queryKey: ['partners'] });
    setStep(null); setNotice(message);
  };
  return <div className="partners-screen">
    <PageHeader title={`${partner.name} · ${text('Partner record', 'Rekodi ya mshirika')}`} subtitle={`${partner.category} · ${partner.contact_masked} · ${partner.address}`}
      above={<Breadcrumbs items={[{ label: text('Partners and offers', 'Washirika na ofa'), to: '/partners' }, { label: partner.name }]}/>}
      meta={<StatusBadge status={statusTone(partner.status)} label={partnerStatusLabel(partner.status, text)}/>}
      action={canManage && partner.status !== 'archived' ? <Button kind="secondary" onClick={() => navigate(`/partners/${encodeURIComponent(partner.id)}/edit`)}>{text('Edit partner…', 'Hariri mshirika…')}</Button> : undefined}/>
    <PartnerRecordTabs partnerId={partner.id} active="profile"/>
    {notice && <p role="status">{notice}</p>}
    {partner.status === 'archived' && <p role="status">{text('This partner was deleted. Its history is kept; reinstate it from Deleted in the partner directory to make changes.', 'Mshirika huyu amefutwa. Historia yake imehifadhiwa; mrejeshe kutoka Zilizofutwa kwenye orodha ya washirika ili kufanya mabadiliko.')}</p>}
    <div className="partner-record-grid">
      <div className="partner-column">
        <RegistrationPanel record={partner} kind="partners" recordId={partner.id} version={partner.version}>
          {canManage && partner.status !== 'archived' && step !== 'licence' && <Button kind="secondary" onClick={() => { setNotice(''); setStep('licence'); }}>{partner.business_licence_document ? text('Replace licence document…', 'Badilisha hati ya leseni…') : text('Upload licence document…', 'Pakia hati ya leseni…')}</Button>}
          {step === 'licence' && <LicenceUpload partner={partner} onCancel={() => setStep(null)} onSaved={updated => void saved(updated, text('Licence document uploaded. Any earlier approval was withdrawn.', 'Hati ya leseni imepakiwa. Idhini ya awali imeondolewa.'))}/>}
        </RegistrationPanel>
        <LocationsPanel locations={partner.locations}/>
        {partner.shop && <Panel title={text('Merchant shop', 'Duka la mfanyabiashara')}
          description={text('This partner belongs to a merchant shop. Open it to review the shop and its uploaded documents.', 'Mshirika huyu ni wa duka la mfanyabiashara. Lifungue kukagua duka na hati zake zilizopakiwa.')}>
          <dl className="partner-facts">
            <dt>{text('Shop', 'Duka')}</dt><dd><Link to={`/partners/shops/${encodeURIComponent(partner.shop.id)}`}>{partner.shop.name}</Link></dd>
            <dt>{text('Status', 'Hali')}</dt><dd>{partner.shop.status}</dd>
            <dt>{text('Licence document', 'Hati ya leseni')}</dt><dd>{partner.shop.business_licence_document
              ? `${partner.shop.business_licence_document.mime === 'application/pdf' ? 'PDF' : text('Image', 'Picha')} · ${text('uploaded', 'imepakiwa')} ${eatDate(partner.shop.business_licence_document.uploaded_at)}`
              : text('Not uploaded', 'Haijapakiwa')}</dd>
          </dl>
        </Panel>}
        <Panel title={text('Member-facing copy', 'Maandishi kwa wanachama')} description={text('Each language is reviewed separately by someone other than its author.', 'Kila lugha hukaguliwa kando na mtu asiye mwandishi wake.')}>
          {partner.copy ? <dl className="partner-facts">{partner.reviews.map(review => <div key={review.language} className="partner-copy">
            <dt>{review.language === 'en' ? text('English', 'Kiingereza') : text('Swahili', 'Kiswahili')} <StatusBadge status={review.status === 'approved' ? 'success' : review.status === 'rejected' ? 'danger' : 'neutral'}
              label={review.status === 'approved' ? text('Approved', 'Imeidhinishwa') : review.status === 'rejected' ? text('Rejected', 'Imekataliwa') : text('Not reviewed', 'Haijakaguliwa')}/></dt>
            <dd>{partner.copy?.[review.language]}</dd></div>)}</dl> : <p>{text('No copy yet. Edit the partner to add English and Swahili copy.', 'Bado hakuna maandishi. Hariri mshirika kuongeza Kiingereza na Kiswahili.')}</p>}
        </Panel>
      </div>
      <div className="partner-column">
        <Panel title={text('Listing controls', 'Masharti ya uorodheshaji')} description={session?.is_super_admin ? text('Complete verification and both languages; your owner approval is audited when you publish','Kamilisha uthibitisho na lugha zote mbili; idhini yako inarekodiwa unapochapisha') : text('Verification, bilingual review and independent approval before publishing', 'Uthibitisho, ukaguzi wa lugha mbili na idhini huru kabla ya kuchapisha')}>
          <Blockers title={text('Still required', 'Bado inahitajika')} done={partner.status === 'published' ? text('Published', 'Imechapishwa') : text('Ready to publish', 'Tayari kuchapishwa')}
            items={partner.publish_blockers.map(item => blockerLabel(item, text))}/>
          <dl className="partner-facts">
            <dt>{text('Contact', 'Mawasiliano')}</dt><dd>{partner.contact_verified ? text('Verified', 'Imethibitishwa') : text('Not verified', 'Haijathibitishwa')}</dd>
            <dt>{text('Address', 'Anwani')}</dt><dd>{partner.address_verified ? text('Verified', 'Imethibitishwa') : text('Not verified', 'Haijathibitishwa')}</dd>
            <dt>{text('Approval', 'Idhini')}</dt><dd>{({ not_approved: text('Not approved', 'Haijaidhinishwa'), pending: text('Awaiting independent review', 'Inasubiri ukaguzi huru'), approved: text('Approved', 'Imeidhinishwa'), rejected: text('Rejected', 'Imekataliwa') })[partner.policy_approval.status]}</dd>
          </dl>
          {step && step !== 'licence' ? <StepForm key={step} partner={partner} step={step} onCancel={() => setStep(null)} onSaved={updated => void saved(updated, text('Recorded. The partner record is up to date.', 'Imerekodiwa. Rekodi ya mshirika iko sasa.'))}/>
            : <div className="partner-actions">{availableSteps(partner, permissions, session?.is_super_admin === true).map(kind => <Button key={kind} kind={kind === 'publish' || kind === 'submit' ? 'primary' : 'secondary'} onClick={() => { setNotice(''); setStep(kind); }}>{stepTitle(kind, text)}</Button>)}</div>}
        </Panel>
      </div>
    </div>
  </div>;
}

/** One workflow step: extra inputs for the step, an audited reason and explicit confirmation. */
function StepForm({ partner, step, onCancel, onSaved }: { partner: Partner; step: StepKind; onCancel: () => void; onSaved: (partner: Partner) => void }) {
  const { text } = useCopy();
  const { clear, session } = useStaffSession();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [contact, setContact] = useState(partner.contact_verified);
  const [address, setAddress] = useState(partner.address_verified);
  const [evidence, setEvidence] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const command = useRef<{ json: string; key: string } | null>(null);
  const build = (): PartnerStep | string => {
    if ((!session?.is_super_admin || step === 'review' && decision === 'reject') && reason.trim().length < 10) return text('Enter a reason of at least 10 characters.', 'Weka sababu ya angalau herufi 10.');
    if (!confirmed) return text('Confirm before continuing.', 'Thibitisha kabla ya kuendelea.');
    const base = { version: partner.version, confirmed: true as const, reason: reason.trim() };
    switch (step) {
      case 'verification':
        if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(evidence.trim())) return text('Enter an internal evidence ID.', 'Weka ID ya ushahidi wa ndani.');
        return { step: 'verification', body: { ...base, contact_verified: contact, address_verified: address, evidence_ids: [evidence.trim()] } };
      case 'copy-en': case 'copy-sw': {
        const language = step === 'copy-en' ? 'en' : 'sw';
        const review = partner.reviews.find(item => item.language === language);
        return { step: 'language-reviews', body: { ...base, language, copy_hash: review?.copy_hash ?? '', decision } };
      }
      case 'review': return { step: 'review', body: { ...base, decision, request_hash: partner.policy_approval.request_hash ?? '' } };
      default: return { step, body: base };
    }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const payload = build();
    if (typeof payload === 'string') { setError(payload); return; }
    const json = JSON.stringify(payload);
    if (command.current?.json !== json) command.current = { json, key: crypto.randomUUID() };
    setBusy(true); setError('');
    try { onSaved(await runPartnerStep(partner.id, payload, command.current.key)); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    } finally { setBusy(false); }
  };
  const decides = ['copy-en', 'copy-sw', 'review'].includes(step);
  return <form className="partner-step" noValidate onSubmit={event => void submit(event)} aria-label={stepTitle(step, text)}>
    <h3>{stepTitle(step, text).replace('…', '')}</h3>
    {(step === 'copy-en' || step === 'copy-sw') && <blockquote>{partner.copy?.[step === 'copy-en' ? 'en' : 'sw']}</blockquote>}
    {step === 'review' && <p>{text('You are approving the exact record shown on this page. Any later change withdraws the approval.', 'Unaidhinisha rekodi halisi iliyo kwenye ukurasa huu. Mabadiliko yoyote baadaye yanaondoa idhini.')}</p>}
    {step === 'verification' && <>
      <label className="partner-check"><input type="checkbox" checked={contact} onChange={event => setContact(event.target.checked)}/>{text('Contact verified', 'Mawasiliano yamethibitishwa')}</label>
      <label className="partner-check"><input type="checkbox" checked={address} onChange={event => setAddress(event.target.checked)}/>{text('Address verified', 'Anwani imethibitishwa')}</label>
      <label htmlFor="step-evidence">{text('Evidence ID', 'ID ya ushahidi')}<input id="step-evidence" value={evidence} onChange={event => setEvidence(event.target.value)} maxLength={100}/></label>
    </>}
    {decides && <fieldset><legend>{text('Decision', 'Uamuzi')}</legend>
      {(['approve', 'reject'] as const).map(value => <label key={value} className="partner-check"><input type="radio" name="decision" checked={decision === value} onChange={() => setDecision(value)}/>{value === 'approve' ? text('Approve', 'Idhinisha') : text('Reject', 'Kataa')}</label>)}
    </fieldset>}
    <label htmlFor="step-reason">{session?.is_super_admin && !(step === 'review' && decision === 'reject') ? text('Note · optional and audited', 'Maelezo · hiari na yanarekodiwa') : text('Reason · audited', 'Sababu · inakaguliwa')}<textarea id="step-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={2000}/></label>
    <label className="partner-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>{text('I confirm this decision.', 'Nathibitisha uamuzi huu.')}</label>
    {error && <p role="alert">{error}</p>}
    <div className="two-buttons"><Button type="button" kind="secondary" disabled={busy} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>
      <Button type="submit" kind={decides && decision === 'reject' ? 'danger' : 'primary'} disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : text('Confirm', 'Thibitisha')}</Button></div>
  </form>;
}

function LicenceUpload({ partner, onCancel, onSaved }: { partner: Partner; onCancel: () => void; onSaved: (partner: Partner) => void }) {
  const { text } = useCopy();
  const { clear, session } = useStaffSession();
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) { setError(text('Choose a PDF or image file.', 'Chagua faili la PDF au picha.')); return; }
    if (file.size > 5 * 1024 * 1024) { setError(text('The file must be at most 5 MB.', 'Faili lisizidi MB 5.')); return; }
    if ((!session?.is_super_admin && reason.trim().length < 10) || !confirmed) { setError(text('Enter a reason of at least 10 characters and confirm.', 'Weka sababu ya angalau herufi 10 na uthibitishe.')); return; }
    setBusy(true); setError('');
    try { onSaved(await uploadPartnerLicence(partner.id, { version: partner.version, confirmed: true, reason: reason.trim() }, file, key.current)); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      key.current = crypto.randomUUID();
      setError(failureMessage(failure, text));
    } finally { setBusy(false); }
  };
  return <form className="partner-step" noValidate onSubmit={event => void submit(event)} aria-label={text('Upload licence document', 'Pakia hati ya leseni')}>
    <label htmlFor="licence-file">{text('Licence document · PDF, JPEG, PNG or WebP, up to 5 MB', 'Hati ya leseni · PDF, JPEG, PNG au WebP, hadi MB 5')}
      <input id="licence-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={event => { setFile(event.target.files?.[0] ?? null); key.current = crypto.randomUUID(); }}/></label>
    <label htmlFor="licence-reason">{session?.is_super_admin ? text('Note · optional and audited', 'Maelezo · hiari na yanarekodiwa') : text('Reason · audited', 'Sababu · inakaguliwa')}<textarea id="licence-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={2000}/></label>
    <label className="partner-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>{text('This is the partner’s current business licence.', 'Hii ni leseni ya sasa ya biashara ya mshirika.')}</label>
    {error && <p role="alert">{error}</p>}
    <div className="two-buttons"><Button type="button" kind="secondary" disabled={busy} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>
      <Button type="submit" disabled={busy}>{busy ? text('Uploading…', 'Inapakia…') : text('Upload document', 'Pakia hati')}</Button></div>
  </form>;
}

export function PartnerCreateScreen() {
  const { session } = useStaffSession();
  const { text } = useCopy();
  const navigate = useNavigate();
  const client = useQueryClient();
  return <div className="partners-screen">
    <PageHeader title={text('Add partner', 'Ongeza mshirika')} subtitle={session?.is_super_admin ? text('Save a draft, complete verification and publish with your audited owner approval.','Hifadhi rasimu, kamilisha uthibitisho na uchapishe kwa idhini yako inayorekodiwa.') : text('Saved as a draft. Verification, copy review and independent approval follow before publishing.', 'Huhifadhiwa kama rasimu. Uthibitisho, ukaguzi wa maandishi na idhini huru hufuata kabla ya kuchapisha.')}
      above={<Breadcrumbs items={[{ label: text('Partners and offers', 'Washirika na ofa'), to: '/partners' }, { label: text('Add partner', 'Ongeza mshirika') }]}/>}/>
    <PartnerForm onCancel={() => navigate('/partners')} onSaved={partner => { client.setQueryData(['partner', partner.id], partner); void client.invalidateQueries({ queryKey: ['partners'] }); navigate(`/partners/${encodeURIComponent(partner.id)}`); }}/>
  </div>;
}

export function PartnerEditScreen() {
  const { partnerId = '' } = useParams();
  const { text } = useCopy();
  const navigate = useNavigate();
  const client = useQueryClient();
  const result = useQuery({ queryKey: ['partner', partnerId], queryFn: ({ signal }) => loadPartner(partnerId, signal), retry: false });
  useExpiry(result.error);
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const back = `/partners/${encodeURIComponent(result.data.id)}`;
  return <div className="partners-screen">
    <PageHeader title={`${text('Edit partner', 'Hariri mshirika')} · ${result.data.name}`} subtitle={`${text('Version', 'Toleo')} ${result.data.version}`} above={<Breadcrumbs items={[{ label: text('Partners and offers', 'Washirika na ofa'), to: '/partners' }, { label: result.data.name, to: back }, { label: text('Edit', 'Hariri') }]}/>}/>
    <PartnerForm partner={result.data} onCancel={() => navigate(back)} onSaved={partner => { client.setQueryData(['partner', partner.id], partner); void client.invalidateQueries({ queryKey: ['partners'] }); navigate(back); }}/>
  </div>;
}
