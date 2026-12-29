import { useRef, useState } from 'react';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, StatusBadge } from '../../design/components';
import { failureMessage, useCopy } from './partner-copy';

/** Shown on a business a Super Administrator approved for testing with incomplete documents (staging only). */
export function TestingApprovalNote() {
  const { text } = useCopy();
  return <p className="testing-approval"><StatusBadge status="pending" label={text('Approved for testing', 'Imeidhinishwa kwa majaribio')}/> {text('Its documents are incomplete. This approval counts on staging only.', 'Hati zake hazijakamilika. Idhini hii inafanya kazi kwenye staging pekee.')}</p>;
}

/**
 * Approve a business with incomplete documents, with the fixed reason "testing". Render it only when the server
 * reports testing_approval "available"; production never does, and refuses the request.
 */
export function TestingApprovalForm<T>({ label, run, onSaved }: { label: string; run: (key: string) => Promise<T>; onSaved: (record: T) => void | Promise<void> }) {
  const { text } = useCopy();
  const { clear } = useStaffSession();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!confirmed) { setError(text('Confirm before continuing.', 'Thibitisha kabla ya kuendelea.')); return; }
    setBusy(true); setError('');
    try { await onSaved(await run(key.current)); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    } finally { setBusy(false); }
  };
  return <form className="partner-step testing-approval" noValidate onSubmit={event => void submit(event)} aria-label={label}>
    <h3>{label}</h3>
    <p>{text('Staging only. Approves this business although the items above are missing. The reason is recorded as “testing”.', 'Staging pekee. Inaidhinisha biashara hii ingawa vipengele vilivyo juu havipo. Sababu hurekodiwa kama “testing”.')}</p>
    <label className="partner-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>{text('I confirm this is a test approval.', 'Nathibitisha hii ni idhini ya majaribio.')}</label>
    {error && <p role="alert">{error}</p>}
    <Button type="submit" kind="secondary" disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : label}</Button>
  </form>;
}
