import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { completePasswordReset } from '../../api/staff-admin';
import { StaffAuthError } from '../../api/staff-auth';
import { Button } from '../../design/components';
import { BrandLogo } from '../../app/BrandLogo';
import { PasswordInput } from '../../design/PasswordInput';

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
  const [error, setError] = useState('');
  const [completedKind, setCompletedKind] = useState<Awaited<ReturnType<typeof completePasswordReset>> | null>(null);
  const running = useRef(false);
  useEffect(() => { window.history.replaceState(window.history.state, '', window.location.pathname); }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (running.current || !complete) return;
    if (!strong(password)) { setError(text('Use at least 12 characters with upper and lower case letters and a number.', 'Tumia angalau herufi 12 zenye herufi kubwa, ndogo na namba.')); return; }
    if (password !== confirmation) { setError(text('The passwords do not match.', 'Manenosiri hayafanani.')); return; }
    running.current = true; setBusy(true); setError('');
    try {
      const kind = await completePasswordReset({ token: link.token, email: link.email, password, password_confirmation: confirmation });
      setPassword(''); setConfirmation(''); setCompletedKind(kind);
    } catch (failure) {
      setError(failure instanceof StaffAuthError && failure.status === 422
        ? text('This link has expired or was already used. Ask your Ravu administrator for a new one.', 'Kiungo hiki kimeisha muda au kimeshatumika. Omba kingine kwa msimamizi wako wa Ravu.')
        : failure instanceof StaffAuthError && failure.status === 429
          ? text('Too many attempts. Wait a minute and try again.', 'Majaribio mengi mno. Subiri dakika moja kisha ujaribu tena.')
          : text('Your password could not be changed right now. Try again.', 'Nenosiri halikuweza kubadilishwa kwa sasa. Jaribu tena.'));
    } finally { running.current = false; setBusy(false); }
  };
  return <div className="login-page"><aside className="login-brand" aria-label="Ravu"><BrandLogo/><div className="login-brand-copy"><p className="login-eyebrow">RAVU</p><h2>{link.member ? 'Ravu' : text('Control Centre', 'Kituo cha Usimamizi')}</h2><p>{link.member ? text('Set a new password and continue in the Ravu app.', 'Weka nenosiri jipya na uendelee kwenye programu ya Ravu.') : text('Named staff access with mandatory authenticator verification.', 'Ufikiaji wa watumishi wenye uthibitishaji wa lazima.')}</p></div></aside>
    <main className="login-main"><div className="login-languages" aria-label={text('Language', 'Lugha')}><button aria-pressed={!sw} onClick={() => void i18n.changeLanguage('en')}>EN</button><button aria-pressed={sw} onClick={() => void i18n.changeLanguage('sw')}>SW</button></div>
      <div className="login-form-container"><h1>{text('Set a new password', 'Weka nenosiri jipya')}</h1>
        {completedKind ? <>
          <p role="status">{completedKind === 'staff'
            ? text('Your password is changed and every session was signed out. Sign in with your new password and authenticator code.', 'Nenosiri limebadilishwa na vipindi vyote vimefungwa. Ingia kwa nenosiri jipya na msimbo wa kithibitishaji.')
            : text('Your password is changed and every device was signed out. Open the Ravu app and sign in with your new password.', 'Nenosiri limebadilishwa na vifaa vyote vimeondolewa. Fungua programu ya Ravu na uingie kwa nenosiri jipya.')}</p>
          {completedKind === 'staff' && <Link className="button primary" to="/login">{text('Sign in', 'Ingia')}</Link>}
        </> : !complete ? <p role="alert">{text('Open the complete link from your email.', 'Fungua kiungo kamili kutoka barua pepe yako.')}</p> : <form noValidate onSubmit={event => void submit(event)} aria-busy={busy}>
          <p id="reset-policy">{text('Choose at least 12 characters with upper and lower case letters and a number. This link works once.', 'Tumia angalau herufi 12 zenye herufi kubwa, ndogo na namba. Kiungo hiki kinatumika mara moja.')}</p>
          {/* Lets password managers save the new password against the right account. */}
          <input type="email" name="username" autoComplete="username" value={link.email} readOnly hidden/>
          <label htmlFor="reset-password">{text('New password', 'Nenosiri jipya')}</label><PasswordInput id="reset-password" maxLength={128} autoComplete="new-password" required disabled={busy} aria-describedby="reset-policy" value={password} onChange={event => setPassword(event.target.value)}/>
          <label htmlFor="reset-confirmation">{text('Confirm password', 'Thibitisha nenosiri')}</label><PasswordInput id="reset-confirmation" maxLength={128} autoComplete="new-password" required disabled={busy} value={confirmation} onChange={event => setConfirmation(event.target.value)}/>
          {error && <p role="alert" className="login-error">{error}</p>}
          <Button type="submit" className="login-submit" disabled={busy || !password || !confirmation}>{busy ? text('Saving…', 'Inahifadhi…') : text('Set new password', 'Weka nenosiri jipya')}</Button>
        </form>}
      </div></main></div>;
}
