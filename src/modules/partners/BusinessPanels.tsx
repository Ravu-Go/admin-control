import { ActionToast } from '../../design/ActionToast';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { RegistrationDocuments } from './RegistrationDocuments';
import { DocumentChecklist, useUploads } from './DocumentStatus';
import { readLicence, type BusinessLocation } from '../../api/partners';
import { reauthenticateStaff, StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { eatDate, failureMessage, useCopy } from './partner-copy';

const PdfEvidence = lazy(() => import('../verification/PdfEvidence'));
const ready = () => undefined;

const tinLabel = (tin: string | null) => tin ? `${tin.slice(0, 3)}-${tin.slice(3, 6)}-${tin.slice(6)}` : '—';

interface Registration {
  tin: string | null; business_licence_number: string | null; business_licence_expires_on: string | null;
  business_licence_document: { mime: string; size: number; uploaded_at: string } | null;
}

export function RegistrationPanel({ record, kind, recordId, version, children }: { record: Registration; kind: 'partners' | 'shops'; recordId: string; version: number; children?: React.ReactNode }) {
  const { text } = useCopy();
  const uploads = useUploads(kind, recordId, version);
  const { session } = useStaffSession();
  const canReadLicence = session?.permissions.includes('pii.disclose') && session.permissions.includes('marketplace.read');
  const expired = record.business_licence_expires_on !== null && new Date(`${record.business_licence_expires_on}T23:59:59+03:00`) < new Date();
  return <Panel title={text('Tax and licence', 'Kodi na leseni')} description={text('Branches reuse these unless they carry their own.', 'Matawi hutumia hizi isipokuwa yana zake.')}>
    <dl className="partner-facts">
      <dt>TIN</dt><dd>{record.tin ? tinLabel(record.tin) : <StatusBadge status="danger" label={text('Missing', 'Haipo')}/>}</dd>
      <dt>{text('Business licence', 'Leseni ya biashara')}</dt><dd>{record.business_licence_number ?? <StatusBadge status="danger" label={text('Missing', 'Haipo')}/>}</dd>
      <dt>{text('Licence expiry', 'Kuisha kwa leseni')}</dt><dd>{record.business_licence_expires_on ? <>{eatDate(`${record.business_licence_expires_on}T12:00:00+03:00`)}{expired && <> <StatusBadge status="danger" label={text('Expired', 'Imeisha muda')}/></>}</> : '—'}</dd>
    </dl>
    <DocumentChecklist appLicence={record.business_licence_document} uploads={uploads} label={text('Registration documents', 'Hati za usajili')}/>
    {record.business_licence_document && canReadLicence && <LicenceViewer key={[kind, recordId, version, session?.staff_id].join(':')} kind={kind} recordId={recordId} version={version}/>}
    <RegistrationDocuments kind={kind} recordId={recordId} version={version}/>
    {children}
  </Panel>;
}

/** Opening the private licence file needs a stated purpose; the API audits it and never replays the response. */
function LicenceViewer({ kind, recordId, version }: { kind: 'partners' | 'shops'; recordId: string; version: number }) {
  const { text } = useCopy();
  const { clear } = useStaffSession();
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [preview, setPreview] = useState<{ blob: Blob; url: string | null } | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!preview) return;
    const hide = () => { if (document.visibilityState === 'hidden') setPreview(null); };
    const timer = window.setTimeout(() => setPreview(null), 4 * 60_000);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
      if (preview.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);
  const previewError = text('The licence could not be previewed safely.', 'Leseni haikuweza kuonyeshwa kwa usalama.');
  const failPreview = useCallback(() => { setPreview(null); setError(previewError); }, [previewError]);
  const open = async () => {
    if (pending.current || purpose.trim().length < 10 || !password) return;
    const controller = new AbortController();
    pending.current = controller;
    const proof = password;
    setPassword(''); setBusy(true); setError(''); setPreview(null);
    try {
      await reauthenticateStaff({ password: proof, action: 'pii.disclose' }, controller.signal);
      if (controller.signal.aborted) return;
      const blob = await readLicence(kind, recordId, { version, confirmed: true, reason: purpose.trim(), purpose: purpose.trim() }, controller.signal);
      if (controller.signal.aborted) return;
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(blob.type)) throw new StaffAuthError(0, 'unavailable');
      setPreview({ blob, url: blob.type === 'application/pdf' ? null : URL.createObjectURL(blob) });
      setPurpose('');
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return <div className="licence-viewer">
    <label htmlFor={`${kind}-licence-purpose`}>{text('Purpose for opening the licence · audited', 'Sababu ya kufungua leseni · inakaguliwa')}
      <input id={`${kind}-licence-purpose`} value={purpose} onChange={event => setPurpose(event.target.value)} maxLength={500} disabled={busy}/></label>
    <label htmlFor={kind + '-licence-password'}>{text('Current password for the licence', 'Nenosiri la sasa la kufungua leseni')}
      <input id={kind + '-licence-password'} type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy}/></label>
    {error && <ActionToast kind="error" message={error}/>}
    <Button type="button" kind="secondary" disabled={busy || !password || purpose.trim().length < 10} onClick={() => void open()}>{busy ? text('Opening…', 'Inafungua…') : text('Open licence document', 'Fungua hati ya leseni')}</Button>
    {preview && <div className="registration-document-preview">
      <Button kind="secondary" onClick={() => setPreview(null)}>{text('Close licence', 'Funga leseni')}</Button>
      <div className="registration-document-pages" role="region" aria-label={text('Private licence preview', 'Mwonekano wa leseni ya faragha')}>
        {preview.url ? <img src={preview.url} alt={text('Business licence', 'Leseni ya biashara')} onError={failPreview}/>
          : <Suspense fallback={<p role="status">{text('Preparing PDF…', 'Inaandaa PDF…')}</p>}>
            <PdfEvidence blob={preview.blob} id={recordId} label={text('Business licence', 'Leseni ya biashara')}
              loadingLabel={text('Preparing PDF…', 'Inaandaa PDF…')} onReady={ready} onError={failPreview}/>
          </Suspense>}
      </div>
    </div>}
  </div>;
}

export function LocationsPanel({ locations }: { locations: BusinessLocation[] }) {
  const { text } = useCopy();
  return <Panel title={text('Business locations', 'Maeneo ya biashara')} showDescription description={`${locations.length} ${text('location(s) · primary first', 'eneo/maeneo · kuu kwanza')}`}>
    <ul className="location-summary">
      {locations.map(location => <li key={location.id}>
        <strong>{location.label}</strong>{location.is_primary && <> <StatusBadge status="success" label={text('Primary', 'Kuu')}/></>}
        <span>{location.address}{location.area_code ? ` · ${location.area_code}` : ''}{location.phone_masked ? ` · ${location.phone_masked}` : ''}</span>
        <span>TIN: {location.uses_business_tin ? text('same as business', 'sawa na ya biashara') : tinLabel(location.tin)}</span>
        <span>{text('Licence', 'Leseni')}: {location.uses_business_licence ? text('same as business', 'sawa na ya biashara')
          : `${location.business_licence_number ?? '—'} · ${text('expires', 'inaisha')} ${location.business_licence_expires_on ? eatDate(`${location.business_licence_expires_on}T12:00:00+03:00`) : '—'}`}</span>
      </li>)}
    </ul>
  </Panel>;
}

export function Blockers({ items, done, title }: { items: string[]; done: string; title: string }) {
  const { text } = useCopy();
  return <div className="partner-blockers"><strong>{title}</strong>
    {items.length ? <ul>{items.map(item => <li key={item}>{item}</li>)}</ul> : <p><StatusBadge status="success" label={done}/></p>}
    <span className="muted">{text('Checked by the server on every action.', 'Hukaguliwa na seva kila hatua.')}</span>
  </div>;
}
