import { ActionToast } from '../../design/ActionToast';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { changeAccountContact, editAccount, type AccountContactChange, type AccountDetail } from '../../api/accounts';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, Panel } from '../../design/components';
import { SegmentedFilter } from '../../design/SegmentedFilter';

type Text = (en: string, sw: string) => string;
function useText(): Text {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  return (en, translation) => sw ? translation : en;
}

/** Accepts +255 7XX XXX XXX, 07XX XXX XXX or 7XXXXXXXX and returns the canonical +255 form the API stores. */
export function canonicalPhone(value: string): string {
  const digits = value.replace(/[\s()-]/g, '');
  if (/^0[67][0-9]{8}$/.test(digits)) return `+255${digits.slice(1)}`;
  if (/^[67][0-9]{8}$/.test(digits)) return `+255${digits}`;
  if (/^255[67][0-9]{8}$/.test(digits)) return `+${digits}`;
  return digits;
}

function explain(failure: unknown, text: Text): { message: string; blocked?: boolean; stale?: boolean } {
  if (!(failure instanceof StaffAuthError)) return { message: text('The outcome could not be confirmed. Your draft is kept; try again.', 'Matokeo hayajathibitishwa. Rasimu yako imehifadhiwa; jaribu tena.') };
  if (failure.code === 'step_up_required') return { message: text('Your password check was used or has expired. Confirm again to repeat it.', 'Uthibitisho wa nenosiri umetumika au umeisha muda. Thibitisha tena kurudia.') };
  if (failure.status === 403) return { message: text('Permission changed. This action is blocked.', 'Ruhusa imebadilika. Hatua imezuiwa.'), blocked: true };
  if (failure.code === 'no_change') return { message: text('Nothing changed: the account already has these details.', 'Hakuna kilichobadilika: akaunti tayari ina taarifa hizi.') };
  if (failure.code === 'contact_in_use') return { message: text('That phone number or email already belongs to another account. Nothing was changed.', 'Namba ya simu au barua pepe hiyo tayari ni ya akaunti nyingine. Hakuna kilichobadilishwa.') };
  if (failure.status === 409) return { message: text('The account changed since you opened it. Close this form and reload the account before trying again.', 'Akaunti imebadilika tangu uifungue. Funga fomu hii na pakia akaunti tena kabla ya kujaribu.'), stale: true };
  if (failure.code.startsWith('invalid:')) return { message: text('The server refused a field: check the format and try again.', 'Seva imekataa sehemu fulani: kagua muundo na ujaribu tena.') };
  return { message: text('The outcome could not be confirmed. Your draft is kept; try again.', 'Matokeo hayajathibitishwa. Rasimu yako imehifadhiwa; jaribu tena.') };
}

/** Keeps one idempotency key per distinct command so a retried submit replays instead of repeating. */
function useCommandKey() {
  const command = useRef<{ json: string; key: string } | null>(null);
  return (payload: object) => {
    const json = JSON.stringify(payload);
    if (command.current?.json !== json) command.current = { json, key: crypto.randomUUID() };
    return command.current.key;
  };
}

export function AccountDetailsEditor({ account, onCancel, onSaved }: { account: AccountDetail; onCancel: () => void; onSaved: (part: 'name' | 'contact') => Promise<void> }) {
  const text = useText();
  const [part, setPart] = useState<'name' | 'contact'>('name');
  return <Panel title={text('Edit account details', 'Hariri taarifa za akaunti')} description={text('Correct what the member asked to change. Every change is audited with your reason.', 'Sahihisha kile mwanachama aliomba kubadilisha. Kila badiliko linakaguliwa pamoja na sababu yako.')}
    info={<p>{text('Contacts stay masked here. Changing a sign-in phone or email asks for your password again, signs the member out everywhere and makes them re-verify the new contact.', 'Mawasiliano yanabaki yamefichwa hapa. Kubadili simu au barua pepe ya kuingia kunahitaji nenosiri lako tena, kunamtoa mwanachama kila mahali na kumtaka athibitishe mawasiliano mapya.')}</p>}>
    <SegmentedFilter label={text('Detail to edit', 'Taarifa ya kuhariri')} value={part} onChange={value => setPart(value as typeof part)}
      options={[{ id: 'name', label: text('Name', 'Jina') }, { id: 'contact', label: text('Sign-in phone or email', 'Simu au barua pepe ya kuingia') }]}/>
    {part === 'name' ? <NameForm key="name" account={account} onCancel={onCancel} onSaved={() => onSaved('name')}/> : <ContactForm key="contact" account={account} onCancel={onCancel} onSaved={() => onSaved('contact')}/>}
  </Panel>;
}

function NameForm({ account, onCancel, onSaved }: { account: AccountDetail; onCancel: () => void; onSaved: () => Promise<void> }) {
  const text = useText();
  const { clear } = useStaffSession();
  const keyFor = useCommandKey();
  const schema = z.object({
    name: z.string().trim().min(2, text('Enter the full name.', 'Weka jina kamili.')).max(120).regex(/^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u, text('Use letters, spaces, apostrophes, hyphens and dots only.', 'Tumia herufi, nafasi, apostrofi, vistari na nukta pekee.')),
    reason: z.string().trim().min(10, text('Enter at least 10 characters.', 'Weka angalau herufi 10.')).max(2000),
  });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { name: '', reason: '' } });
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { document.getElementById('account-edit-name')?.focus(); }, []);
  const submit = async (values: z.infer<typeof schema>) => {
    if (blocked) return;
    const payload = { version: account.version, confirmed: true as const, reason: values.reason, display_name: values.name.replace(/\s+/g, ' ') };
    setError('');
    try { await editAccount(account.id, payload, keyFor(payload)); await onSaved(); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      const outcome = explain(failure, text);
      setError(outcome.message);
      if (outcome.blocked || outcome.stale) setBlocked(true);
    }
  };
  return <form noValidate className="account-status-form account-edit-form" aria-label={text('Edit name', 'Hariri jina')} onSubmit={event => void handleSubmit(submit)(event)}>
    <p className="muted">{text('Shown now as', 'Inaonyeshwa sasa kama')} <strong>{account.display_name}</strong>. {text('Type the full corrected name.', 'Andika jina kamili lililosahihishwa.')}</p>
    <label htmlFor="account-edit-name">{text('Full name', 'Jina kamili')}<input id="account-edit-name" autoComplete="off" {...register('name')} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'account-edit-name-error' : undefined} disabled={isSubmitting}/>{errors.name && <span role="alert" id="account-edit-name-error">{errors.name.message}</span>}</label>
    <label htmlFor="account-edit-name-reason">{text('Reason for the change · staff only', 'Sababu ya badiliko · wafanyakazi pekee')}<textarea id="account-edit-name-reason" {...register('reason')} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'account-edit-name-reason-error' : undefined} disabled={isSubmitting}/>{errors.reason && <span role="alert" id="account-edit-name-reason-error">{errors.reason.message}</span>}</label>
    {error && <ActionToast kind="error" message={error}/>}
    <div className="two-buttons"><Button type="button" kind="secondary" disabled={isSubmitting} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button><Button type="submit" disabled={isSubmitting || blocked}>{isSubmitting ? text('Saving…', 'Inahifadhi…') : text('Save name', 'Hifadhi jina')}</Button></div>
  </form>;
}

function ContactForm({ account, onCancel, onSaved }: { account: AccountDetail; onCancel: () => void; onSaved: () => Promise<void> }) {
  const text = useText();
  const { clear } = useStaffSession();
  const keyFor = useCommandKey();
  const schema = z.object({
    phone: z.string().trim().refine(value => value === '' || /^\+255[67][0-9]{8}$/.test(canonicalPhone(value)), text('Use a Tanzanian mobile number, such as +255 712 345 678.', 'Tumia namba ya simu ya Tanzania, mfano +255 712 345 678.')),
    email: z.string().trim().refine(value => value === '' || z.email().safeParse(value).success, text('Enter a valid email address.', 'Weka barua pepe sahihi.')),
    reason: z.string().trim().min(10, text('Enter at least 10 characters.', 'Weka angalau herufi 10.')).max(2000),
    evidence: z.string().trim().min(1, text('Enter the case where the member proved who they are.', 'Weka kesi ambapo mwanachama alithibitisha utambulisho wake.')).max(100).regex(/^[A-Za-z0-9_.:-]*$/, text('Use an internal case ID, not personal data or a URL.', 'Tumia ID ya kesi ya ndani, si taarifa binafsi au URL.')),
    confirmed: z.boolean().refine(value => value, text('Confirm before continuing.', 'Thibitisha kabla ya kuendelea.')),
  }).refine(values => values.phone !== '' || values.email !== '', { path: ['phone'], message: text('Enter a new phone number, a new email, or both.', 'Weka namba mpya ya simu, barua pepe mpya, au vyote.') });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { phone: '', email: '', reason: '', evidence: '', confirmed: false } });
  const [pending, setPending] = useState<AccountContactChange | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { document.getElementById('account-edit-phone')?.focus(); }, []);
  const review = (values: z.infer<typeof schema>) => {
    if (blocked) return;
    setError('');
    setPending({ version: account.version, confirmed: true, reason: values.reason, evidence_reference: values.evidence,
      ...(values.phone ? { phone: canonicalPhone(values.phone) } : {}), ...(values.email ? { email: values.email.toLowerCase() } : {}) });
  };
  const send = async (payload: AccountContactChange) => {
    setSaving(true);
    try { await changeAccountContact(account.id, payload, keyFor(payload)); await onSaved(); }
    catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      const outcome = explain(failure, text);
      setError(outcome.message);
      if (outcome.blocked || outcome.stale) setBlocked(true);
    } finally { setSaving(false); }
  };
  const busy = isSubmitting || saving || !!pending;
  return <><form noValidate className="account-status-form account-edit-form" aria-label={text('Change sign-in contact', 'Badili mawasiliano ya kuingia')} onSubmit={event => void handleSubmit(review)(event)}>
    <p className="muted">{text('Current phone', 'Simu ya sasa')} <strong>{account.phone_masked}</strong>{account.email_masked ? <> · {text('current email', 'barua pepe ya sasa')} <strong>{account.email_masked}</strong></> : null}. {text('Fill in only what changes.', 'Jaza kile kinachobadilika pekee.')}</p>
    <label htmlFor="account-edit-phone">{text('New phone number · optional', 'Namba mpya ya simu · hiari')}<input id="account-edit-phone" type="tel" inputMode="tel" autoComplete="off" placeholder="+255 7XX XXX XXX" {...register('phone')} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'account-edit-phone-error' : undefined} disabled={busy}/>{errors.phone && <span role="alert" id="account-edit-phone-error">{errors.phone.message}</span>}</label>
    <label htmlFor="account-edit-email">{text('New email · optional', 'Barua pepe mpya · hiari')}<input id="account-edit-email" type="email" autoComplete="off" {...register('email')} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'account-edit-email-error' : undefined} disabled={busy}/>{errors.email && <span role="alert" id="account-edit-email-error">{errors.email.message}</span>}</label>
    <label htmlFor="account-edit-evidence">{text('Identity evidence reference · required', 'Rejea ya ushahidi wa utambulisho · lazima')}<input id="account-edit-evidence" autoComplete="off" {...register('evidence')} aria-invalid={!!errors.evidence} aria-describedby={errors.evidence ? 'account-edit-evidence-error' : undefined} disabled={busy}/>{errors.evidence && <span role="alert" id="account-edit-evidence-error">{errors.evidence.message}</span>}</label>
    <label htmlFor="account-edit-contact-reason">{text('Reason for the change · staff only', 'Sababu ya badiliko · wafanyakazi pekee')}<textarea id="account-edit-contact-reason" {...register('reason')} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'account-edit-contact-reason-error' : undefined} disabled={busy}/>{errors.reason && <span role="alert" id="account-edit-contact-reason-error">{errors.reason.message}</span>}</label>
    <div className="account-warning"><strong>{text('The member will be signed out everywhere', 'Mwanachama atatolewa kila mahali')}</strong><p>{text('They sign in again with the new contact and must verify it. A driver is taken offline until then.', 'Ataingia tena kwa mawasiliano mapya na lazima ayathibitishe. Dereva atatolewa mtandaoni hadi hapo.')}</p></div>
    <label className="account-edit-check" htmlFor="account-edit-confirmed"><input id="account-edit-confirmed" type="checkbox" {...register('confirmed')} aria-invalid={!!errors.confirmed} aria-describedby={errors.confirmed ? 'account-edit-confirmed-error' : undefined} disabled={busy}/>{text('I confirmed this request came from the account holder.', 'Nimethibitisha ombi hili limetoka kwa mwenye akaunti.')}{errors.confirmed && <span role="alert" id="account-edit-confirmed-error">{errors.confirmed.message}</span>}</label>
    {error && <ActionToast kind="error" message={error}/>}
    <div className="two-buttons"><Button type="button" kind="secondary" disabled={busy} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button><Button type="submit" kind="danger" disabled={busy || blocked}>{saving ? text('Saving…', 'Inahifadhi…') : text('Change contact…', 'Badili mawasiliano…')}</Button></div>
  </form>
    {pending && <CriticalActionDialog action="accounts.manage" actionLabel={text('Change this member’s sign-in contact', 'Badili mawasiliano ya kuingia ya mwanachama huyu')} contextKey={JSON.stringify([account.id, account.version, pending])}
      onCancel={() => setPending(null)} onVerified={() => { const payload = pending; setPending(null); void send(payload); }}/>}
  </>;
}
