import { ActionToast } from '../design/ActionToast';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KpiCard, Panel, StatusBadge } from '../design/components';
import { PageHeader } from '../design/PageHeader';
import { Icon } from '../design/Icon';
import { PasswordInput } from '../design/PasswordInput';
import { VerificationCodeInput } from '../design/VerificationCodeInput';
import { StaffAuthError } from '../api/staff-auth';
import { loadOwnProfile, normalisePhone, sendPhoneCode, updateOwnName, verifyPhone, type StaffProfile } from '../api/staff-profile';
import { PasswordChange } from './PasswordChange';
import { useStaffSession } from './StaffSession';

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const expiredSession = (failure: unknown) => failure instanceof StaffAuthError && [401, 419].includes(failure.status);

/** Same shell as KpiCard, without RollingNumber, so a per-second countdown does not re-animate every tick. */
function SessionCard({ expiry }: { expiry: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const left = Math.max(0, Math.ceil((expiry - now) / 1000));
  return <section className={`kpi-card has-icon${left <= 120 ? ' tone-amber' : ''}`} aria-label={t('sessionLabel')}>
    <span>{t('sessionLabel')}</span><small/>
    <strong className="account-clock" role="timer" aria-live="off">{clock(left)}</strong>
    <p>{t('sessionDetail')}</p>
    <span className="kpi-icon" aria-hidden="true"><Icon name="clock" size={18}/></span>
  </section>;
}

/** Own display name: edit, then an explicit confirmation; the current version guards against a stale form. */
function NameEditor({ profile, onSaved, onConflict, onExpired }: { profile: StaffProfile; onSaved: (profile: StaffProfile) => void; onConflict: () => void; onExpired: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(profile.display_name);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'status' | 'alert'; key: string } | null>(null);
  const key = useRef<string | null>(null);
  const cleaned = name.trim().replace(/\s+/g, ' ');
  const invalid = cleaned.length < 2 || cleaned.length > 120 || /[<>]/.test(cleaned);
  const unchanged = cleaned === profile.display_name;
  const save = async () => {
    if (busy) return;
    key.current ??= crypto.randomUUID();
    setBusy(true); setMessage(null);
    try {
      const saved = await updateOwnName(cleaned, profile.version, key.current);
      key.current = null; setConfirming(false); setName(saved.display_name); setMessage({ kind: 'status', key: 'nameSaved' }); onSaved(saved);
    } catch (failure) {
      if (expiredSession(failure)) { onExpired(); return; }
      key.current = null; setConfirming(false);
      if (failure instanceof StaffAuthError && failure.status === 409) { onConflict(); return; }
      setMessage({ kind: 'alert', key: failure instanceof StaffAuthError && failure.status === 422 ? 'nameInvalid' : 'profileUnavailable' });
    } finally { setBusy(false); }
  };
  return <form className="account-field" noValidate onSubmit={event => { event.preventDefault(); if (!invalid && !unchanged) setConfirming(true); }}>
    <label htmlFor="own-name">{t('displayName')}</label>
    <p className="account-field-help" id="own-name-help">{t('displayNameHelp')}</p>
    <div className="account-field-row">
      <input id="own-name" value={name} maxLength={120} autoComplete="name" disabled={busy || confirming} aria-describedby="own-name-help" aria-invalid={invalid}
        onChange={event => { setName(event.target.value); setMessage(null); }}/>
      {!confirming && <button type="submit" className="button secondary" disabled={invalid || unchanged || busy}>{t('saveName')}</button>}
    </div>
    {invalid && name.length > 0 && <p className="field-error" role="alert">{t('nameInvalid')}</p>}
    {confirming && <div className="account-confirm" role="group" aria-label={t('confirmNameChange')}>
      <p>{t('confirmNameCopy', { name: cleaned })}</p>
      <div className="account-confirm-actions">
        <button type="button" className="button primary" disabled={busy} onClick={() => void save()}>{t(busy ? 'submitted' : 'confirmNameChange')}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={() => { setConfirming(false); setName(profile.display_name); }}>{t('cancel')}</button>
      </div>
    </div>}
    {message && <p role={message.kind} className={message.kind === 'alert' ? 'login-error' : 'account-saved'}>{t(message.key)}</p>}
  </form>;
}

/** New number + current password, then the code sent to that number. The old number stays until the code is proven. */
function PhoneEditor({ profile, onSaved, onExpired }: { profile: StaffProfile; onSaved: (profile: StaffProfile) => void; onExpired: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<{ id: string; target: string; expiresAt: number; retryAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [now, setNow] = useState(Date.now);
  const password = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000)) : 0;
  const cooldown = challenge ? Math.max(0, Math.ceil((challenge.retryAt - now) / 1000)) : 0;
  const target = normalisePhone(phone);
  const reset = () => { request.current?.abort(); request.current = null; setOpen(false); setChallenge(null); setPhone(''); setCode(''); setError(''); setBusy(false); };
  const fail = (failure: unknown, sending: boolean) => {
    if (expiredSession(failure)) { onExpired(); return; }
    setError(failure instanceof StaffAuthError && failure.status === 429 ? 'loginRateLimited'
      : failure instanceof StaffAuthError && failure.status === 422 ? sending ? 'phoneCodeRefused' : 'phoneCodeInvalid' : 'phoneUnavailable');
  };
  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (request.current || !target || !password.current?.value) return;
    const current = password.current.value; password.current.value = '';
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(''); setSaved(false);
    try {
      const sent = await sendPhoneCode(target, current, controller.signal);
      if (controller.signal.aborted) return;
      const at = Date.now();
      setNow(at); setCode(''); setChallenge({ id: sent.challenge_id, target, expiresAt: at + sent.expires_in * 1000, retryAt: at + sent.resend_after * 1000 });
    } catch (failure) { if (!controller.signal.aborted) fail(failure, true); }
    finally { if (request.current === controller) request.current = null; if (!controller.signal.aborted) setBusy(false); }
  };
  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (request.current || !challenge || code.length !== 6 || remaining === 0) return;
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError('');
    try {
      const updated = await verifyPhone(challenge.id, code, controller.signal);
      if (controller.signal.aborted) return;
      reset(); setSaved(true); onSaved(updated);
    } catch (failure) { if (!controller.signal.aborted) { setCode(''); fail(failure, false); } }
    finally { if (request.current === controller) request.current = null; if (!controller.signal.aborted) setBusy(false); }
  };
  return <div className="account-field">
    <span className="account-field-label" id="own-phone-label">{t('phoneNumber')}</span>
    <div className="account-field-row account-phone-current" aria-labelledby="own-phone-label">
      <strong className="account-phone">{profile.phone ?? t('noPhone')}</strong>
      {profile.phone && <StatusBadge status={profile.phone_verified ? 'success' : 'pending'} label={t(profile.phone_verified ? 'phoneVerified' : 'phoneUnverified')}/>}
      {!open && <button type="button" className="button secondary" onClick={() => { setOpen(true); setSaved(false); }}>{t(profile.phone ? 'changePhone' : 'addPhone')}</button>}
    </div>
    {saved && <ActionToast message={t('phoneSaved')}/>}
    {open && !challenge && <form className="account-phone-form" onSubmit={event => void send(event)} aria-busy={busy}>
      <p className="account-field-help">{t('phoneChangeHelp')}</p>
      <label htmlFor="new-phone">{t('newPhone')}</label>
      <input id="new-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+255 7XX XXX XXX" maxLength={20} value={phone} disabled={busy}
        aria-invalid={phone.length > 0 && !target} aria-describedby="new-phone-format" onChange={event => { setPhone(event.target.value); setError(''); }}/>
      <p id="new-phone-format" className={phone.length > 0 && !target ? 'field-error' : 'account-field-help'}>{t('phoneFormat')}</p>
      <label htmlFor="phone-current-password">{t('currentPassword')}</label>
      <PasswordInput ref={password} id="phone-current-password" autoComplete="current-password" required maxLength={512} disabled={busy}/>
      <div className="account-confirm-actions">
        <button type="submit" className="button primary" disabled={busy || !target}>{t(busy ? 'sendingCode' : 'sendPhoneCode')}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={reset}>{t('cancel')}</button>
      </div>
    </form>}
    {open && challenge && <form className="account-phone-form" noValidate onSubmit={event => void verify(event)} aria-busy={busy}>
      <p role="status" className="verification-sent">{t('phoneCodeSent', { phone: challenge.target })}</p>
      <VerificationCodeInput id="phone-code" label={t('phoneVerificationCode')} value={code} onChange={setCode} disabled={busy || remaining === 0} aria-describedby="phone-code-expiry"/>
      <p id="phone-code-expiry" className={remaining === 0 ? 'field-error' : 'verification-expiry'} role="timer" aria-live="off">{remaining === 0 ? t('phoneCodeExpired') : t('emailCodeExpires', { time: clock(remaining) })}</p>
      <div className="account-confirm-actions">
        <button type="submit" className="button primary" disabled={busy || code.length !== 6 || remaining === 0}>{t(busy ? 'verifying' : 'verifyPhone')}</button>
        <button type="button" className="button secondary" disabled={busy || cooldown > 0} onClick={() => { setChallenge(null); setCode(''); setError(''); }}>{cooldown > 0 ? t('resendCountdown', { count: cooldown }) : t('resendCode')}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={reset}>{t('cancel')}</button>
      </div>
    </form>}
    {error && <ActionToast kind="error" message={t(error)}/>}
  </div>;
}

function ContactDetails() {
  const { t } = useTranslation();
  const { clear, refresh } = useStaffSession();
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadOwnProfile(controller.signal).then(loaded => { if (!controller.signal.aborted) { setProfile(loaded); setFailed(false); } },
      failure => { if (controller.signal.aborted) return; if (expiredSession(failure)) clear(); else setFailed(true); });
    return () => controller.abort();
  }, [attempt, clear]);
  const [conflict, setConflict] = useState(false);
  const reload = useCallback(() => setAttempt(value => value + 1), []);
  const saved = (next: StaffProfile) => { setConflict(false); setProfile(next); void refresh(); };
  return <Panel title={t('contactDetails')} description={t('contactDetailsHelp')} className="account-contact">
    {!profile && !failed && <p className="account-loading" role="status">{t('loading')}</p>}
    {failed && <p role="alert" className="login-error">{t('profileUnavailable')} <button type="button" className="button secondary" onClick={reload}>{t('retry')}</button></p>}
    {profile && <>
      <NameEditor key={attempt} profile={profile} onSaved={saved} onConflict={() => { setConflict(true); reload(); }} onExpired={clear}/>
      {conflict && <p role="alert" className="login-error">{t('profileChanged')}</p>}
      <div className="account-field">
        <span className="account-field-label">{t('staffEmail')}</span>
        <div className="account-field-row"><strong>{profile.email}</strong></div>
        <p className="account-field-help">{t('emailManaged')}</p>
      </div>
      <PhoneEditor profile={profile} onSaved={saved} onExpired={clear}/>
    </>}
  </Panel>;
}

export function AccountSecurityPage() {
  const { t } = useTranslation();
  const { clear, session } = useStaffSession();
  const expiry = session ? Math.min(Date.parse(session.session_expires_at), Date.parse(session.idle_expires_at)) : 0;
  return <div className="account-security">
    <PageHeader title={t('accountSecurityTitle')} subtitle={t('accountSecuritySubtitle')}/>
    <div className="account-glance">
      <KpiCard icon="account" tone={session?.is_super_admin ? 'blue' : undefined} label={t('signedInAs')} context="" value={session?.display_name ?? null}
        detail={session?.is_super_admin ? t('roleSuperAdmin') : session?.role ?? ''}/>
      <KpiCard icon="shield" tone="green" label={t('twoFactor')} context="" value={t('twoFactorOn')} detail={t('twoFactorDetail')}/>
      <SessionCard expiry={expiry}/>
    </div>
    <div className="account-columns">
      <ContactDetails/>
      <Panel title={t('changePassword')} className="account-password"><PasswordChange onChanged={clear} onExpired={clear}/></Panel>
    </div>
  </div>;
}
