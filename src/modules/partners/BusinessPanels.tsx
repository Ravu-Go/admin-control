import { useState } from 'react';
import { RegistrationDocuments } from './RegistrationDocuments';
import { readLicence, type BusinessLocation } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge } from '../../design/components';
import { eatDate, failureMessage, useCopy } from './partner-copy';

const tinLabel = (tin: string | null) => tin ? `${tin.slice(0, 3)}-${tin.slice(3, 6)}-${tin.slice(6)}` : '—';

interface Registration {
  tin: string | null; business_licence_number: string | null; business_licence_expires_on: string | null;
  business_licence_document: { mime: string; size: number; uploaded_at: string } | null;
}

export function RegistrationPanel({ record, kind, recordId, version, children }: { record: Registration; kind: 'partners' | 'shops'; recordId: string; version: number; children?: React.ReactNode }) {
  const { text } = useCopy();
  const expired = record.business_licence_expires_on !== null && new Date(`${record.business_licence_expires_on}T23:59:59+03:00`) < new Date();
  return <Panel title={text('Tax and licence', 'Kodi na leseni')} description={text('Branches reuse these unless they carry their own.', 'Matawi hutumia hizi isipokuwa yana zake.')}>
    <dl className="partner-facts">
      <dt>TIN</dt><dd>{record.tin ? tinLabel(record.tin) : <StatusBadge status="danger" label={text('Missing', 'Haipo')}/>}</dd>
      <dt>{text('Business licence', 'Leseni ya biashara')}</dt><dd>{record.business_licence_number ?? <StatusBadge status="danger" label={text('Missing', 'Haipo')}/>}</dd>
      <dt>{text('Licence expiry', 'Kuisha kwa leseni')}</dt><dd>{record.business_licence_expires_on ? <>{eatDate(`${record.business_licence_expires_on}T12:00:00+03:00`)}{expired && <> <StatusBadge status="danger" label={text('Expired', 'Imeisha muda')}/></>}</> : '—'}</dd>
      <dt>{text('Licence document', 'Hati ya leseni')}</dt><dd>{record.business_licence_document
        ? `${record.business_licence_document.mime === 'application/pdf' ? 'PDF' : text('Image', 'Picha')} · ${text('uploaded', 'imepakiwa')} ${eatDate(record.business_licence_document.uploaded_at)}`
        : <span>{text('Check partner uploads below', 'Kagua hati za mshirika hapa chini')}</span>}</dd>
    </dl>
    {record.business_licence_document && <LicenceViewer kind={kind} recordId={recordId} version={version}/>}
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
  const open = async () => {
    if (purpose.trim().length < 10 || busy) { setError(text('State why you need the document (at least 10 characters).', 'Eleza kwa nini unahitaji hati (angalau herufi 10).')); return; }
    setBusy(true); setError('');
    try {
      const blob = await readLicence(kind, recordId, { version, confirmed: true, reason: purpose.trim(), purpose: purpose.trim() });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setPurpose('');
    } catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    } finally { setBusy(false); }
  };
  return <div className="licence-viewer">
    <label htmlFor={`${kind}-licence-purpose`}>{text('Purpose for opening the licence · audited', 'Sababu ya kufungua leseni · inakaguliwa')}
      <input id={`${kind}-licence-purpose`} value={purpose} onChange={event => setPurpose(event.target.value)} maxLength={500} disabled={busy}/></label>
    {error && <p role="alert">{error}</p>}
    <Button type="button" kind="secondary" disabled={busy} onClick={() => void open()}>{busy ? text('Opening…', 'Inafungua…') : text('Open licence document', 'Fungua hati ya leseni')}</Button>
  </div>;
}

export function LocationsPanel({ locations }: { locations: BusinessLocation[] }) {
  const { text } = useCopy();
  return <Panel title={text('Business locations', 'Maeneo ya biashara')} description={`${locations.length} ${text('location(s) · primary first', 'eneo/maeneo · kuu kwanza')}`}>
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
