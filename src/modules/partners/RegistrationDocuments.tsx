import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadRegistrationDocuments, readRegistrationDocument, type BusinessKind, type RegistrationDocument } from '../../api/partner-documents';
import { reauthenticateStaff, StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, StatusBadge } from '../../design/components';
import { eatDate, failureMessage, useCopy, useExpiry } from './partner-copy';
import './RegistrationDocuments.css';

const PdfEvidence = lazy(() => import('../verification/PdfEvidence'));
type Preview = { id: string; type: RegistrationDocument['type']; blob: Blob; url: string | null };
export function RegistrationDocuments({ kind, recordId, version }: { kind: BusinessKind; recordId: string; version: number }) {
  const { session } = useStaffSession();
  // A changed identity, permission set or business version destroys the previous private view and pending request.
  return <DocumentReader key={`${kind}:${recordId}:${version}:${session?.staff_id}:${session?.permissions.join(',')}`} kind={kind} recordId={recordId} version={version}/>;
}

function DocumentReader({ kind, recordId, version }: { kind: BusinessKind; recordId: string; version: number }) {
  const { text } = useCopy(); const { session, clear } = useStaffSession(); const fieldId = useId();
  const result = useQuery({ queryKey: ['registration-documents', kind, recordId, version], queryFn: ({ signal }) => loadRegistrationDocuments(kind, recordId, signal), retry: false, gcTime: 0 });
  useExpiry(result.error);
  const [purpose, setPurpose] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [preview, setPreview] = useState<Preview | null>(null), [previewFailed, setPreviewFailed] = useState(false);
  const abort = useRef<AbortController | null>(null), alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; abort.current?.abort(); }; }, []);
  useEffect(() => {
    if (!preview) return;
    const close = () => { setPreview(null); setPassword(''); };
    const hide = () => { if (document.visibilityState === 'hidden') close(); };
    const timer = window.setTimeout(close, 4 * 60_000);
    document.addEventListener('visibilitychange', hide);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', hide); if (preview.url) URL.revokeObjectURL(preview.url); };
  }, [preview]);
  const failedPreview = useCallback(() => { setPreview(null); setPreviewFailed(true); }, []);
  const readyPreview = useCallback(() => undefined, []);
  const labels: Record<RegistrationDocument['type'], string> = {
    business_licence: text('Business licence', 'Leseni ya biashara'), tin_certificate: text('TIN certificate', 'Cheti cha TIN'),
    brela_registration: text('BRELA registration', 'Usajili wa BRELA'), owner_id: text('Owner’s ID', 'Kitambulisho cha mmiliki'), branch_licence: text('Branch business licence', 'Leseni ya tawi'),
  };
  const canRead = !!session?.permissions.includes('pii.disclose') && !!session?.permissions.includes('marketplace.read');
  const stale = !!result.data && result.data.meta.record_version !== version;
  const open = async (file: RegistrationDocument) => {
    if (lock.current || !canRead || stale) return;
    if (purpose.trim().length < 10 || !password) { setError(text('Enter your password and a purpose of at least 10 characters.', 'Weka nenosiri na sababu yenye angalau herufi 10.')); return; }
    const businessVersion = result.data?.meta.business_version;
    if (!businessVersion) return;
    lock.current = true; setBusy(true); setError(''); setPreviewFailed(false); setPreview(null);
    const controller = new AbortController(); abort.current = controller;
    const proof = password; setPassword('');
    try {
      await reauthenticateStaff({ password: proof, action: 'pii.disclose' }, controller.signal);
      if (controller.signal.aborted) return;
      const blob = await readRegistrationDocument(kind, recordId, file.id, { version, business_version: businessVersion, document_version: file.version,
        confirmed: true, reason: purpose.trim(), purpose: purpose.trim() }, controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      if (blob.type !== file.mime || blob.size !== file.size) throw new StaffAuthError(0, 'unavailable');
      setPreview({ id: file.id, type: file.type, blob, url: blob.type === 'application/pdf' ? null : URL.createObjectURL(blob) });
      setPurpose('');
    } catch (failure) {
      if (!alive.current || controller.signal.aborted) return;
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      const code = failure instanceof StaffAuthError ? failure.code : '';
      setError(['registration_document_unavailable', 'registration_documents_unavailable'].includes(code)
        ? text('The private file is unavailable. Restore its storage connection, then refresh the uploads.', 'Faili ya faragha haipatikani. Rejesha muunganisho wa hifadhi kisha sasisha hati.')
        : code === 'registration_document_changed' ? text('This file no longer matches the upload record. Do not approve it; request the original or a new upload.', 'Faili hailingani na rekodi ya upakiaji. Usiidhinishe; omba faili asili au mpya.') : failureMessage(failure, text));
    } finally { lock.current = false; if (alive.current) { setBusy(false); setPassword(''); } }
  };
  return <section className="registration-documents" aria-labelledby={`${fieldId}-heading`}>
    <h3 id={`${fieldId}-heading`}>{text('Partner-uploaded documents', 'Hati zilizopakiwa na mshirika')}</h3>
    <p>{text('Original uploads are available for manual review even when the automatic check cannot complete. Opening a file does not approve it.', 'Hati asili zinapatikana kwa ukaguzi wa mtu hata uhakiki wa kiotomatiki usipokamilika. Kufungua hati si kuiidhinisha.')}</p>
    {result.isPending ? <p role="status">{text('Loading uploads…', 'Inapakia hati…')}</p> : result.isError ? <p role="alert">{text('Uploaded documents could not be listed. Retry without changing the business decision.', 'Hati hazijaweza kuorodheshwa. Jaribu tena bila kubadili uamuzi wa biashara.')}</p> : <>
      {stale && <p role="alert">{text('This business changed. Reload the record before opening its documents.', 'Biashara imebadilika. Pakia rekodi tena kabla ya kufungua hati.')}</p>}
      {!result.data.data.length ? <p>{text('No partner-portal uploads are recorded for this business. App licence uploads, when present, appear above.', 'Hakuna hati za tovuti zilizorekodiwa kwa biashara hii. Hati za programu huonekana hapo juu zikipo.')}</p> : <>
        {canRead ? <div className="partner-step"><label htmlFor={`${fieldId}-purpose`}>{text('Purpose for opening documents · audited', 'Sababu ya kufungua hati · inarekodiwa')}
          <input id={`${fieldId}-purpose`} value={purpose} maxLength={500} disabled={busy} onChange={event => setPurpose(event.target.value)}/></label>
          <label htmlFor={`${fieldId}-password`}>{text('Current password', 'Nenosiri la sasa')}<input id={`${fieldId}-password`} type="password" autoComplete="current-password" value={password} disabled={busy} onChange={event => setPassword(event.target.value)}/></label></div>
          : <p>{text('Opening private uploads requires sensitive-data access permission.', 'Kufungua hati za faragha kunahitaji ruhusa ya taarifa nyeti.')}</p>}
        <ul className="registration-document-list">{result.data.data.map(file => <li key={`${file.id}:${file.version}`}><div><strong>{labels[file.type]}</strong>{file.location_label && <span> · {file.location_label}</span>}<p>{file.mime === 'application/pdf' ? 'PDF' : text('Image', 'Picha')} · {Math.ceil(file.size / 1024)} KB · {eatDate(file.uploaded_at)}</p>
          {!file.available && <StatusBadge status="danger" label={text('Private storage unavailable', 'Hifadhi ya faragha haipatikani')}/>}</div>
          <Button kind="secondary" disabled={!canRead || busy || stale || !file.available} onClick={() => void open(file)}>{text('Open', 'Fungua')} {labels[file.type]}</Button></li>)}</ul>
      </>}
    </>}
    <Button kind="secondary" disabled={busy || result.isFetching} onClick={() => { setPreview(null); setError(''); void result.refetch(); }}>{text('Refresh uploads', 'Sasisha hati')}</Button>
    {busy && <p role="status">{text('Opening protected evidence…', 'Inafungua ushahidi uliolindwa…')}</p>}
    {error && <p role="alert">{error}</p>}
    {previewFailed && <p role="alert">{text('The document could not be previewed safely. Request a clear PDF or image upload.', 'Hati haijaweza kuonyeshwa kwa usalama. Omba PDF au picha iliyo wazi.')}</p>}
    {preview && <div className="registration-document-preview"><h4>{labels[preview.type]}</h4><p>{text('Private preview · closes after four minutes or when this tab is hidden.', 'Mwonekano wa faragha · unafungwa baada ya dakika nne au kichupo kufichwa.')}</p>
      <Button kind="secondary" onClick={() => setPreview(null)}>{text('Close document', 'Funga hati')}</Button>
      <div className="registration-document-pages" role="region" tabIndex={0} aria-label={text('Private document preview', 'Mwonekano wa hati ya faragha')}>
        {preview.url ? <img src={preview.url} alt={labels[preview.type]} onError={failedPreview}/> : <Suspense fallback={<p role="status">{text('Preparing PDF…', 'Inaandaa PDF…')}</p>}><PdfEvidence blob={preview.blob} id={preview.id} label={labels[preview.type]} loadingLabel={text('Preparing PDF…', 'Inaandaa PDF…')} onReady={readyPreview} onError={failedPreview}/></Suspense>}
      </div></div>}
  </section>;
}
