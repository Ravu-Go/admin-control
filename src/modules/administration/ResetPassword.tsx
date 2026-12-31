import { ActionToast } from '../../design/ActionToast';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { completePasswordReset } from '../../api/staff-admin';
import { StaffAuthError } from '../../api/staff-auth';
import { Button } from '../../design/components';
import { BrandLogo } from '../../app/BrandLogo';
import { PasswordInput } from '../../design/PasswordInput';
import './ResetPassword.css';

const strong = (value: string) => value.length >= 12 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value);

/** Opened from an emailed reset link by staff and by app members; the token leaves the address bar straight away. */
export function ResetPassword() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text = (en: string, translation: string) => sw ? translation : en;
  const [link] = useState(() => {
    const values = new URLSearchParams(window.location.hash.slice(1));
    return { token: values.get('token') ?? '', email: values.get('email') ?? '', member: values.get('kind') === 'member' };
  });
  const complete = /^[a-zA-Z0-9]{64}$/.test(link.token) && !!link.email;
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: 'password' | 'confirmation' | 'form'; message: string } | null>(null);
  const [completedKind, setCompletedKind] = useState<Awaited<ReturnType<typeof completePasswordReset>> | null>(null);
  const running = useRef(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  useEffect(() => { window.history.replaceState(window.history.state, '', window.location.pathname); }, []);
  const hint = text('12+ characters, upper and lower case, a number', 'Herufi 12 au zaidi, zenye kubwa, ndogo na namba');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (running.current || !complete) return;
    if (!strong(password)) { setError({ on: 'password', message: hint }); passwordInput.current?.focus(); return; }
    if (password !== confirmation) { setError({ on: 'confirmation', message: text('Passwords do not match', 'Manenosiri hayafanani') }); confirmationInput.current?.focus(); return; }
    running.current = true; setBusy(true); setError(null);
    try {
      const kind = await completePasswordReset({ token: link.token, email: link.email, password, password_confirmation: confirmation });
      setPassword(''); setConfirmation(''); setCompletedKind(kind);
    } catch (failure) {
      setError({ on: 'form', message: failure instanceof StaffAuthError && failure.status === 422
        ? text('This link has expired or was already used. Ask for a new one.', 'Kiungo kimeisha muda au kimeshatumika. Omba kingine.')
        : failure instanceof StaffAuthError && failure.status === 429
          ? text('Too many attempts. Try again in a minute.', 'Majaribio mengi mno. Jaribu tena baada ya dakika moja.')
          : text('Could not save. Try again.', 'Imeshindikana kuhifadhi. Jaribu tena.') });
    } finally { running.current = false; setBusy(false); }
  };
  return <div className="login-page reset-page"><aside className="login-brand" aria-label="Ravu"><BrandLogo/></aside>
    <main className="login-main"><div className="login-languages" aria-label={text('Language', 'Lugha')}><button aria-pressed={!sw} onClick={() => void i18n.changeLanguage('en')}>EN</button><button aria-pressed={sw} onClick={() => void i18n.changeLanguage('sw')}>SW</button></div>
      <div className="login-form-container">
        <h1>{completedKind ? text('Password changed', 'Nenosiri limebadilishwa') : text('Set a new password', 'Weka nenosiri jipya')}</h1>
        {completedKind === 'staff' ? <>
          <p role="status" className="reset-message">{text('Sign in with your new password.', 'Ingia kwa nenosiri lako jipya.')}</p>
          <Link className="button primary login-submit" to="/login">{text('Sign in', 'Ingia')}</Link>
        </> : completedKind ? <p role="status" className="reset-message">{text('Sign in to the Ravu app with your new password.', 'Ingia kwenye programu ya Ravu kwa nenosiri lako jipya.')}</p>
        : !complete ? <p role="alert" className="reset-message">{text('Open the full link from your email.', 'Fungua kiungo kamili kutoka barua pepe yako.')}</p>
        : <form className="reset-form" noValidate onSubmit={event => void submit(event)} aria-busy={busy}>
          {/* Lets password managers save the new password against the right account. */}
          <input type="email" name="username" autoComplete="username" value={link.email} readOnly hidden/>
          <div className="reset-field">
            <label htmlFor="reset-password">{text('New password', 'Nenosiri jipya')}</label>
            <PasswordInput ref={passwordInput} id="reset-password" maxLength={128} autoComplete="new-password" required disabled={busy} aria-invalid={error?.on === 'password'} aria-describedby="reset-hint" value={password} onChange={event => { setPassword(event.target.value); setError(null); }}/>
            <p id="reset-hint" className={error?.on === 'password' ? 'field-error' : 'reset-hint'} role={error?.on === 'password' ? 'alert' : undefined}>{hint}</p>
          </div>
          <div className="reset-field">
            <label htmlFor="reset-confirmation">{text('Confirm password', 'Thibitisha nenosiri')}</label>
            <PasswordInput ref={confirmationInput} id="reset-confirmation" maxLength={128} autoComplete="new-password" required disabled={busy} aria-invalid={error?.on === 'confirmation'} aria-describedby={error?.on === 'confirmation' ? 'reset-mismatch' : undefined} value={confirmation} onChange={event => { setConfirmation(event.target.value); setError(null); }}/>
            {error?.on === 'confirmation' && <p id="reset-mismatch" className="field-error" role="alert">{error.message}</p>}
          </div>
          {error?.on === 'form' && <ActionToast kind="error" message={error.message}/>}
          <Button type="submit" className="login-submit" disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : text('Set new password', 'Weka nenosiri jipya')}</Button>
        </form>}
      </div></main></div>;
}
