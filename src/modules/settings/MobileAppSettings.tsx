import { ActionToast } from '../../design/ActionToast';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AUDIENCES, FEATURE_KEY_PATTERN, LINK_PATTERN, TONES, VERSION_PATTERN, announcementFields, createAnnouncement, createFeature, featureFields, loadMobileApp,
  removeAnnouncement, removeFeature, saveMaintenance, saveSupport, saveVersions, updateAnnouncement, updateFeature,
  type AnnouncementFields, type FeatureFields, type MobileApp, type MobileAppAnnouncement, type MobileAppFeature,
} from '../../api/mobile-app';
import { StaffAuthError } from '../../api/staff-auth';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, Panel, StatusBadge, type ConfirmedCommand } from '../../design/components';
import './MobileAppSettings.css';

type Text = (en: string, sw: string) => string;
type Request = { title: string; version: number; done: string; danger?: boolean; run: (command: ConfirmedCommand) => Promise<MobileApp> };
type Ask = (request: Request) => void;

const EAT_OFFSET = 3 * 60 * 60 * 1000;
/** datetime-local values are East Africa Time (UTC+3, no daylight saving). */
const toLocal = (iso: string | null) => iso ? new Date(Date.parse(iso) + EAT_OFFSET).toISOString().slice(0, 16) : '';
const fromLocal = (value: string) => value ? `${value}:00+03:00` : null;
const blank = (value: string) => value.trim() === '' ? null : value.trim();
const formatTime = (iso: string | null, sw: boolean) => iso ? new Intl.DateTimeFormat(sw ? 'sw-TZ' : 'en-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) + ' EAT' : '';

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string | undefined; error?: string | undefined; children: ReactNode }) {
  return <div className="mobile-field">
    <label htmlFor={id}>{label}</label>
    {children}
    {hint && !error && <p className="mobile-hint" id={`${id}-hint`}>{hint}</p>}
    {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
  </div>;
}

const described = (id: string, error?: string, hint?: string) => ({ 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined });

function MaintenancePanel({ data, canManage, text, ask, sw }: { data: MobileApp; canManage: boolean; text: Text; ask: Ask; sw: boolean }) {
  const id = useId();
  const current = data.settings.maintenance;
  const [enabled, setEnabled] = useState(current.enabled);
  const [message, setMessage] = useState(current.message);
  const [until, setUntil] = useState(toLocal(current.until));
  const [touched, setTouched] = useState(false);
  const messageError = message.trim().length < 5 ? text('Write a message of at least 5 characters.', 'Andika ujumbe wa angalau herufi 5.') : '';
  const [untilError, setUntilError] = useState('');
  const changed = enabled !== current.enabled || message.trim() !== current.message || fromLocal(until) !== (current.until ? fromLocal(toLocal(current.until)) : null);
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    const past = enabled && until && Date.parse(fromLocal(until) as string) <= Date.now() ? text('Choose a time in the future, or leave it empty.', 'Chagua muda ujao, au uache tupu.') : '';
    setUntilError(past);
    if (messageError || past || !changed) return;
    ask({ title: enabled && !current.enabled ? text('Turn on maintenance mode', 'Washa hali ya matengenezo') : !enabled && current.enabled ? text('Turn off maintenance mode', 'Zima hali ya matengenezo') : text('Save maintenance settings', 'Hifadhi mipangilio ya matengenezo'),
      version: data.version, danger: enabled && !current.enabled,
      done: enabled ? text('Maintenance mode is on. App users see the maintenance screen on next launch.', 'Hali ya matengenezo imewashwa. Watumiaji wataona skrini ya matengenezo.') : text('Maintenance settings saved.', 'Mipangilio ya matengenezo imehifadhiwa.'),
      run: command => saveMaintenance({ version: data.version, reason: command.reason, enabled, message: message.trim(), until: fromLocal(until) }, command.idempotencyKey) });
  };
  return <Panel title={text('Maintenance mode', 'Hali ya matengenezo')} className="mobile-panel">
    <p className="mobile-lead">{text('Blocks the app with a message while something is fixed or upgraded.', 'Huzuia programu kwa ujumbe wakati kitu kinarekebishwa.')}</p>
    <div className="mobile-state">
      <StatusBadge status={data.maintenance_active ? 'danger' : 'success'} label={data.maintenance_active ? text('On: app blocked', 'Imewashwa: programu imezuiwa') : text('Off: app available', 'Imezimwa: programu inapatikana')}/>
      {data.maintenance_active && current.until && <span>{text('Ends', 'Inaisha')} {formatTime(current.until, sw)}</span>}
    </div>
    <form className="mobile-form" noValidate onSubmit={submit}>
      <label className="mobile-switch"><input type="checkbox" role="switch" checked={enabled} disabled={!canManage} onChange={event => setEnabled(event.target.checked)}/>{text('Show the maintenance screen', 'Onyesha skrini ya matengenezo')}</label>
      <Field id={`${id}-message`} label={text('Message shown to users', 'Ujumbe kwa watumiaji')} error={touched ? messageError : ''}>
        <textarea id={`${id}-message`} rows={3} maxLength={280} value={message} disabled={!canManage} onChange={event => setMessage(event.target.value)} {...described(`${id}-message`, touched ? messageError : '')}/>
      </Field>
      <Field id={`${id}-until`} label={text('Ends automatically at (EAT, optional)', 'Inaisha yenyewe saa (EAT, hiari)')} hint={text('Leave empty to stay on until you turn it off.', 'Acha tupu ibaki hadi uizime.')} error={touched ? untilError : ''}>
        <input id={`${id}-until`} type="datetime-local" value={until} disabled={!canManage} onChange={event => setUntil(event.target.value)} {...described(`${id}-until`, touched ? untilError : '', 'hint')}/>
      </Field>
      <div className="mobile-actions"><Button kind={enabled && !current.enabled ? 'danger' : 'secondary'} type="submit" disabled={!canManage || !changed}>{text('Save…', 'Hifadhi…')}</Button></div>
    </form>
  </Panel>;
}

function VersionsPanel({ data, canManage, text, ask }: { data: MobileApp; canManage: boolean; text: Text; ask: Ask }) {
  const id = useId();
  const saved = data.settings.versions;
  const [versions, setVersions] = useState({ ios: { min: saved.ios.min ?? '', latest: saved.ios.latest ?? '' }, android: { min: saved.android.min ?? '', latest: saved.android.latest ?? '' } });
  const [message, setMessage] = useState(data.settings.update_message);
  const [touched, setTouched] = useState(false);
  const versionError = (value: string) => value.trim() && !VERSION_PATTERN.test(value.trim()) ? text('Use a version number like 1.4 or 1.4.2.', 'Tumia namba ya toleo kama 1.4 au 1.4.2.') : '';
  const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); } return false; };
  const orderError = (p: 'ios' | 'android') => { const { min, latest } = versions[p]; return min.trim() && latest.trim() && !versionError(min) && !versionError(latest) && newer(min.trim(), latest.trim()) ? text('The minimum cannot be newer than the latest version.', 'Toleo la chini haliwezi kuwa jipya kuliko la karibuni.') : ''; };
  const messageError = message.trim().length < 5 ? text('Write a message of at least 5 characters.', 'Andika ujumbe wa angalau herufi 5.') : '';
  const invalid = (['ios', 'android'] as const).some(p => versionError(versions[p].min) || versionError(versions[p].latest) || orderError(p)) || !!messageError;
  const payload = { ios: { min: blank(versions.ios.min), latest: blank(versions.ios.latest) }, android: { min: blank(versions.android.min), latest: blank(versions.android.latest) } };
  const changed = JSON.stringify(payload) !== JSON.stringify(saved) || message.trim() !== data.settings.update_message;
  const set = (p: 'ios' | 'android', k: 'min' | 'latest') => (value: string) => setVersions(current => ({ ...current, [p]: { ...current[p], [k]: value } }));
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    if (invalid || !changed) return;
    ask({ title: text('Save app version rules', 'Hifadhi kanuni za matoleo'), version: data.version, done: text('Version rules saved. The app applies them on next launch.', 'Kanuni za matoleo zimehifadhiwa.'),
      run: command => saveVersions({ version: data.version, reason: command.reason, versions: payload, update_message: message.trim() }, command.idempotencyKey) });
  };
  return <Panel title={text('App versions', 'Matoleo ya programu')} className="mobile-panel">
    <p className="mobile-lead">{text('Ask or force people to update after a release. Leave a field empty for no rule.', 'Omba au lazimisha watu kusasisha. Acha tupu kama hakuna kanuni.')}</p>
    <form className="mobile-form" noValidate onSubmit={submit}>
      <div className="mobile-platforms">
        {(['ios', 'android'] as const).map(p => <fieldset key={p} className="mobile-platform">
          <legend>{p === 'ios' ? 'iOS' : 'Android'}</legend>
          <Field id={`${id}-${p}-min`} label={text('Minimum (force update)', 'Chini kabisa (lazimisha)')} error={touched ? versionError(versions[p].min) || orderError(p) : ''}>
            <input id={`${id}-${p}-min`} inputMode="decimal" placeholder="1.0.0" maxLength={20} value={versions[p].min} disabled={!canManage} onChange={event => set(p, 'min')(event.target.value)} {...described(`${id}-${p}-min`, touched ? versionError(versions[p].min) || orderError(p) : '')}/>
          </Field>
          <Field id={`${id}-${p}-latest`} label={text('Latest (suggest update)', 'La karibuni (pendekeza)')} error={touched ? versionError(versions[p].latest) : ''}>
            <input id={`${id}-${p}-latest`} inputMode="decimal" placeholder="1.0.0" maxLength={20} value={versions[p].latest} disabled={!canManage} onChange={event => set(p, 'latest')(event.target.value)} {...described(`${id}-${p}-latest`, touched ? versionError(versions[p].latest) : '')}/>
          </Field>
        </fieldset>)}
      </div>
      <Field id={`${id}-message`} label={text('Update message', 'Ujumbe wa kusasisha')} error={touched ? messageError : ''}>
        <textarea id={`${id}-message`} rows={2} maxLength={280} value={message} disabled={!canManage} onChange={event => setMessage(event.target.value)} {...described(`${id}-message`, touched ? messageError : '')}/>
      </Field>
      <div className="mobile-actions"><Button kind="secondary" type="submit" disabled={!canManage || !changed}>{text('Save…', 'Hifadhi…')}</Button></div>
    </form>
  </Panel>;
}

function SupportPanel({ data, canManage, text, ask }: { data: MobileApp; canManage: boolean; text: Text; ask: Ask }) {
  const id = useId();
  const [support, setSupport] = useState(data.settings.support);
  const [links, setLinks] = useState(data.settings.links);
  const [touched, setTouched] = useState(false);
  const phoneError = (v: string) => v.trim() && !/^\+?[0-9 ]{7,20}$/.test(v.trim()) ? text('Use digits, for example +255 700 000 000.', 'Tumia tarakimu, kwa mfano +255 700 000 000.') : '';
  const emailError = support.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support.email.trim()) ? text('Enter a valid email address, or leave it empty.', 'Weka barua pepe sahihi, au iache tupu.') : '';
  const linkError = (v: string) => v.trim() && !LINK_PATTERN.test(v.trim()) ? text('Use an https:// link, a ravu:// app link or a /page path.', 'Tumia kiungo cha https://, ravu:// au /ukurasa.') : '';
  const errors = { phone: phoneError(support.phone), whatsapp: phoneError(support.whatsapp), email: emailError, terms: linkError(links.terms), privacy: linkError(links.privacy), help: linkError(links.help) };
  const trimmed = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.trim()]));
  const changed = JSON.stringify(trimmed(support)) !== JSON.stringify(data.settings.support) || JSON.stringify(trimmed(links)) !== JSON.stringify(data.settings.links);
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    if (Object.values(errors).some(Boolean) || !changed) return;
    const nullable = <T extends Record<string, string>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, blank(v)])) as { [K in keyof T]: string | null };
    ask({ title: text('Save support details and links', 'Hifadhi mawasiliano na viungo'), version: data.version, done: text('Support details and links saved.', 'Mawasiliano na viungo vimehifadhiwa.'),
      run: command => saveSupport({ version: data.version, reason: command.reason, support: nullable(support), links: nullable(links) }, command.idempotencyKey) });
  };
  const input = (key: keyof typeof support, label: string, type = 'text', max = 30) => <Field id={`${id}-${key}`} label={label} error={touched ? (errors as Record<string, string>)[key] : ''}>
    <input id={`${id}-${key}`} type={type} maxLength={max} value={support[key]} disabled={!canManage} onChange={event => setSupport(current => ({ ...current, [key]: event.target.value }))} {...described(`${id}-${key}`, touched ? (errors as Record<string, string>)[key] : '')}/>
  </Field>;
  const link = (key: keyof typeof links, label: string) => <Field id={`${id}-${key}`} label={label} error={touched ? errors[key] : ''}>
    <input id={`${id}-${key}`} inputMode="url" maxLength={500} placeholder="https://" value={links[key]} disabled={!canManage} onChange={event => setLinks(current => ({ ...current, [key]: event.target.value }))} {...described(`${id}-${key}`, touched ? errors[key] : '')}/>
  </Field>;
  return <Panel title={text('Support and links', 'Msaada na viungo')} className="mobile-panel mobile-wide">
    <p className="mobile-lead">{text('Shown on the app’s help and account screens. Empty fields use the website’s own values.', 'Huonyeshwa kwenye skrini za msaada. Sehemu tupu hutumia thamani za tovuti.')}</p>
    <form className="mobile-form" noValidate onSubmit={submit}>
      <div className="mobile-grid">
        {input('phone', text('Support phone', 'Simu ya msaada'), 'tel')}
        {input('whatsapp', 'WhatsApp', 'tel')}
        {input('email', text('Support email', 'Barua pepe ya msaada'), 'email', 120)}
        {input('hours', text('Support hours', 'Saa za msaada'), 'text', 80)}
        {link('terms', text('Terms of service link', 'Kiungo cha masharti'))}
        {link('privacy', text('Privacy policy link', 'Kiungo cha faragha'))}
        {link('help', text('Help centre link', 'Kiungo cha kituo cha msaada'))}
      </div>
      <div className="mobile-actions"><Button kind="secondary" type="submit" disabled={!canManage || !changed}>{text('Save…', 'Hifadhi…')}</Button></div>
    </form>
  </Panel>;
}

const emptyAnnouncement: AnnouncementFields = { title: '', body: '', tone: 'info', audience: 'all', cta_label: null, cta_url: null, min_app_version: null, starts_at: null, ends_at: null, is_active: true, dismissible: true };

function AnnouncementEditor({ record, text, onCancel, onSave }: { record: MobileAppAnnouncement | null; text: Text; onCancel: () => void; onSave: (fields: AnnouncementFields) => void }) {
  const id = useId();
  const initial = record ? announcementFields(record) : emptyAnnouncement;
  const [f, setF] = useState({ ...initial, cta_label: initial.cta_label ?? '', cta_url: initial.cta_url ?? '', min_app_version: initial.min_app_version ?? '', starts_at: toLocal(initial.starts_at), ends_at: toLocal(initial.ends_at) });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF(current => ({ ...current, [key]: value }));
  const errors = {
    title: f.title.trim().length < 2 ? text('Write a title.', 'Andika kichwa.') : '',
    body: f.body.trim().length < 5 ? text('Write a message of at least 5 characters.', 'Andika ujumbe wa angalau herufi 5.') : /<[^>]*>/.test(f.body) ? text('Plain text only.', 'Maandishi ya kawaida tu.') : '',
    cta_label: !f.cta_label.trim() && f.cta_url.trim() ? text('Add a button label for the link.', 'Ongeza jina la kitufe.') : '',
    cta_url: f.cta_label.trim() && !f.cta_url.trim() ? text('Add the button link.', 'Ongeza kiungo cha kitufe.') : f.cta_url.trim() && !LINK_PATTERN.test(f.cta_url.trim()) ? text('Use an https:// link, a ravu:// app link or a /page path.', 'Tumia kiungo cha https://, ravu:// au /ukurasa.') : '',
    min_app_version: f.min_app_version.trim() && !VERSION_PATTERN.test(f.min_app_version.trim()) ? text('Use a version number like 1.4 or 1.4.2.', 'Tumia namba ya toleo kama 1.4.') : '',
    ends_at: f.starts_at && f.ends_at && f.ends_at <= f.starts_at ? text('End after the start time.', 'Mwisho uwe baada ya mwanzo.') : '',
  };
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    onSave({ title: f.title.trim(), body: f.body.trim(), tone: f.tone, audience: f.audience, cta_label: blank(f.cta_label), cta_url: blank(f.cta_url), min_app_version: blank(f.min_app_version),
      starts_at: fromLocal(f.starts_at), ends_at: fromLocal(f.ends_at), is_active: f.is_active, dismissible: f.dismissible });
  };
  const err = (key: keyof typeof errors) => touched ? errors[key] : '';
  const toneLabel: Record<typeof TONES[number], string> = { info: text('Information', 'Taarifa'), success: text('Good news', 'Habari njema'), warning: text('Warning', 'Tahadhari'), critical: text('Urgent', 'Dharura') };
  const audienceLabel: Record<typeof AUDIENCES[number], string> = { all: text('Everyone', 'Kila mtu'), ios: text('iOS only', 'iOS tu'), android: text('Android only', 'Android tu') };
  return <form className="mobile-form mobile-editor" noValidate onSubmit={submit} aria-label={record ? text('Edit announcement', 'Hariri tangazo') : text('New announcement', 'Tangazo jipya')}>
    <h3>{record ? text('Edit announcement', 'Hariri tangazo') : text('New announcement', 'Tangazo jipya')}</h3>
    <div className="mobile-grid">
      <Field id={`${id}-title`} label={`${text('Title', 'Kichwa')} (${f.title.length}/80)`} error={err('title')}><input id={`${id}-title`} maxLength={80} value={f.title} onChange={e => set('title', e.target.value)} {...described(`${id}-title`, err('title'))}/></Field>
      <Field id={`${id}-tone`} label={text('Style', 'Mtindo')}><select id={`${id}-tone`} value={f.tone} onChange={e => set('tone', e.target.value as typeof f.tone)}>{TONES.map(t => <option key={t} value={t}>{toneLabel[t]}</option>)}</select></Field>
      <div className="mobile-span"><Field id={`${id}-body`} label={`${text('Message', 'Ujumbe')} (${f.body.length}/280)`} error={err('body')}><textarea id={`${id}-body`} rows={3} maxLength={280} value={f.body} onChange={e => set('body', e.target.value)} {...described(`${id}-body`, err('body'))}/></Field></div>
      <Field id={`${id}-audience`} label={text('Who sees it', 'Nani anaona')}><select id={`${id}-audience`} value={f.audience} onChange={e => set('audience', e.target.value as typeof f.audience)}>{AUDIENCES.map(a => <option key={a} value={a}>{audienceLabel[a]}</option>)}</select></Field>
      <Field id={`${id}-min`} label={text('Only app version or newer (optional)', 'Toleo hili au jipya tu (hiari)')} error={err('min_app_version')}><input id={`${id}-min`} maxLength={20} placeholder="1.0.0" value={f.min_app_version} onChange={e => set('min_app_version', e.target.value)} {...described(`${id}-min`, err('min_app_version'))}/></Field>
      <Field id={`${id}-cta-label`} label={text('Button label (optional)', 'Jina la kitufe (hiari)')} error={err('cta_label')}><input id={`${id}-cta-label`} maxLength={30} value={f.cta_label} onChange={e => set('cta_label', e.target.value)} {...described(`${id}-cta-label`, err('cta_label'))}/></Field>
      <Field id={`${id}-cta-url`} label={text('Button link', 'Kiungo cha kitufe')} hint="https://…, ravu://… /page" error={err('cta_url')}><input id={`${id}-cta-url`} maxLength={500} value={f.cta_url} onChange={e => set('cta_url', e.target.value)} {...described(`${id}-cta-url`, err('cta_url'), 'hint')}/></Field>
      <Field id={`${id}-starts`} label={text('Show from (EAT, optional)', 'Onyesha kuanzia (EAT, hiari)')}><input id={`${id}-starts`} type="datetime-local" value={f.starts_at} onChange={e => set('starts_at', e.target.value)}/></Field>
      <Field id={`${id}-ends`} label={text('Hide after (EAT, optional)', 'Ficha baada ya (EAT, hiari)')} error={err('ends_at')}><input id={`${id}-ends`} type="datetime-local" value={f.ends_at} onChange={e => set('ends_at', e.target.value)} {...described(`${id}-ends`, err('ends_at'))}/></Field>
    </div>
    <label className="mobile-switch"><input type="checkbox" checked={f.is_active} onChange={e => set('is_active', e.target.checked)}/>{text('Active', 'Hai')}</label>
    <label className="mobile-switch"><input type="checkbox" checked={f.dismissible} onChange={e => set('dismissible', e.target.checked)}/>{text('People can dismiss it', 'Watu wanaweza kulifunga')}</label>
    <div className="mobile-actions"><Button type="submit">{text('Save announcement…', 'Hifadhi tangazo…')}</Button><Button kind="secondary" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button></div>
  </form>;
}

function AnnouncementsPanel({ data, canManage, text, ask, sw }: { data: MobileApp; canManage: boolean; text: Text; ask: Ask; sw: boolean }) {
  const [editing, setEditing] = useState<MobileAppAnnouncement | 'new' | null>(null);
  const stateLabel = { live: text('Live', 'Hai'), scheduled: text('Scheduled', 'Imepangwa'), ended: text('Ended', 'Imeisha'), paused: text('Paused', 'Imesitishwa') };
  const stateTone = { live: 'success', scheduled: 'pending', ended: 'neutral', paused: 'neutral' } as const;
  const save = (record: MobileAppAnnouncement | null) => (fields: AnnouncementFields) => ask(record
    ? { title: text('Save announcement', 'Hifadhi tangazo'), version: record.version, done: text('Announcement updated.', 'Tangazo limesasishwa.'), run: c => updateAnnouncement(record.id, fields, { version: record.version, reason: c.reason }, c.idempotencyKey) }
    : { title: text('Publish announcement', 'Chapisha tangazo'), version: 0, done: text('Announcement saved.', 'Tangazo limehifadhiwa.'), run: c => createAnnouncement(fields, c.reason, c.idempotencyKey) });
  return <Panel title={text('Announcements', 'Matangazo')} className="mobile-panel mobile-wide">
    <div className="mobile-heading-row">
      <p className="mobile-lead">{text('Banners inside the app, optionally scheduled and limited to one platform.', 'Mabango ndani ya programu, yanaweza kupangwa kwa muda.')}</p>
      {canManage && editing === null && <Button kind="secondary" icon="add" onClick={() => setEditing('new')}>{text('New announcement', 'Tangazo jipya')}</Button>}
    </div>
    {editing === 'new' && <AnnouncementEditor record={null} text={text} onCancel={() => setEditing(null)} onSave={save(null)}/>}
    {data.announcements.length === 0 && editing !== 'new' ? <p className="mobile-empty">{text('No announcements yet.', 'Hakuna matangazo bado.')}</p>
      : <ul className="mobile-list" aria-label={text('Announcements', 'Matangazo')}>
        {data.announcements.map(a => <li key={a.id} className={`mobile-item tone-${a.tone}`}>
          {editing !== 'new' && editing?.id === a.id ? <AnnouncementEditor record={a} text={text} onCancel={() => setEditing(null)} onSave={save(a)}/> : <>
            <div className="mobile-item-main">
              <div className="mobile-item-title"><strong>{a.title}</strong><StatusBadge status={stateTone[a.state]} label={stateLabel[a.state]}/></div>
              <p>{a.body}</p>
              <p className="mobile-meta">{[a.audience === 'all' ? text('Everyone', 'Kila mtu') : a.audience === 'ios' ? 'iOS' : 'Android', a.min_app_version ? `≥ ${a.min_app_version}` : '',
                a.starts_at ? `${text('from', 'kuanzia')} ${formatTime(a.starts_at, sw)}` : '', a.ends_at ? `${text('until', 'hadi')} ${formatTime(a.ends_at, sw)}` : '', a.cta_label ? `${text('Button', 'Kitufe')}: ${a.cta_label}` : ''].filter(Boolean).join(' · ')}</p>
            </div>
            {canManage && <div className="mobile-item-actions">
              <Button kind="ghost" onClick={() => ask({ title: a.is_active ? text('Pause announcement', 'Sitisha tangazo') : text('Resume announcement', 'Rejesha tangazo'), version: a.version,
                done: a.is_active ? text('Announcement paused.', 'Tangazo limesitishwa.') : text('Announcement resumed.', 'Tangazo limerejeshwa.'),
                run: c => updateAnnouncement(a.id, { ...announcementFields(a), is_active: !a.is_active }, { version: a.version, reason: c.reason }, c.idempotencyKey) })}>{a.is_active ? text('Pause…', 'Sitisha…') : text('Resume…', 'Rejesha…')}</Button>
              <Button kind="ghost" onClick={() => setEditing(a)}>{text('Edit', 'Hariri')}</Button>
              <Button kind="ghost" className="mobile-remove" onClick={() => ask({ title: text('Remove announcement', 'Ondoa tangazo'), version: a.version, danger: true, done: text('Announcement removed.', 'Tangazo limeondolewa.'),
                run: c => removeAnnouncement(a.id, { version: a.version, reason: c.reason }, c.idempotencyKey) })}>{text('Remove…', 'Ondoa…')}</Button>
            </div>}
          </>}
        </li>)}
      </ul>}
  </Panel>;
}

const emptyFeature: FeatureFields = { key: '', name: '', description: null, enabled: false, platforms: 'all', min_app_version: null };

function FeatureEditor({ record, text, taken, onCancel, onSave }: { record: MobileAppFeature | null; text: Text; taken: string[]; onCancel: () => void; onSave: (fields: FeatureFields) => void }) {
  const id = useId();
  const initial = record ? featureFields(record) : emptyFeature;
  const [f, setF] = useState({ ...initial, description: initial.description ?? '', min_app_version: initial.min_app_version ?? '' });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF(current => ({ ...current, [key]: value }));
  const errors = {
    name: f.name.trim().length < 2 ? text('Write a name.', 'Andika jina.') : '',
    key: !FEATURE_KEY_PATTERN.test(f.key) ? text('Lowercase letters, numbers and underscores, starting with a letter (e.g. fleet_dashboard).', 'Herufi ndogo, namba na _, ianze na herufi (mfano fleet_dashboard).') : taken.includes(f.key) ? text('Another feature switch already uses this key.', 'Swichi nyingine inatumia ufunguo huu.') : '',
    min_app_version: f.min_app_version.trim() && !VERSION_PATTERN.test(f.min_app_version.trim()) ? text('Use a version number like 1.4 or 1.4.2.', 'Tumia namba ya toleo kama 1.4.') : '',
  };
  const err = (key: keyof typeof errors) => touched ? errors[key] : '';
  const submit = (event: FormEvent) => {
    event.preventDefault(); setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    onSave({ key: f.key, name: f.name.trim(), description: blank(f.description), enabled: f.enabled, platforms: f.platforms, min_app_version: blank(f.min_app_version) });
  };
  return <form className="mobile-form mobile-editor" noValidate onSubmit={submit} aria-label={record ? text('Edit feature switch', 'Hariri swichi') : text('New feature switch', 'Swichi mpya')}>
    <h3>{record ? text('Edit feature switch', 'Hariri swichi') : text('New feature switch', 'Swichi mpya')}</h3>
    <div className="mobile-grid">
      <Field id={`${id}-name`} label={text('Name', 'Jina')} error={err('name')}><input id={`${id}-name`} maxLength={80} value={f.name} onChange={e => set('name', e.target.value)} {...described(`${id}-name`, err('name'))}/></Field>
      <Field id={`${id}-key`} label={text('Key (used by the app)', 'Ufunguo (unaotumiwa na programu)')} hint={text('Agree this with the app team.', 'Kubaliana na timu ya programu.')} error={err('key')}><input id={`${id}-key`} maxLength={50} value={f.key} onChange={e => set('key', e.target.value.trim())} {...described(`${id}-key`, err('key'), 'hint')}/></Field>
      <Field id={`${id}-platforms`} label={text('Platforms', 'Majukwaa')}><select id={`${id}-platforms`} value={f.platforms} onChange={e => set('platforms', e.target.value as typeof f.platforms)}><option value="all">{text('iOS and Android', 'iOS na Android')}</option><option value="ios">iOS</option><option value="android">Android</option></select></Field>
      <Field id={`${id}-min`} label={text('Needs app version (optional)', 'Inahitaji toleo (hiari)')} error={err('min_app_version')}><input id={`${id}-min`} maxLength={20} placeholder="1.0.0" value={f.min_app_version} onChange={e => set('min_app_version', e.target.value)} {...described(`${id}-min`, err('min_app_version'))}/></Field>
      <div className="mobile-span"><Field id={`${id}-description`} label={text('Description (optional)', 'Maelezo (hiari)')}><input id={`${id}-description`} maxLength={280} value={f.description} onChange={e => set('description', e.target.value)}/></Field></div>
    </div>
    <label className="mobile-switch"><input type="checkbox" role="switch" checked={f.enabled} onChange={e => set('enabled', e.target.checked)}/>{text('On in the app', 'Imewashwa kwenye programu')}</label>
    <div className="mobile-actions"><Button type="submit">{text('Save switch…', 'Hifadhi swichi…')}</Button><Button kind="secondary" onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button></div>
  </form>;
}

function FeaturesPanel({ data, canManage, text, ask }: { data: MobileApp; canManage: boolean; text: Text; ask: Ask }) {
  const [editing, setEditing] = useState<MobileAppFeature | 'new' | null>(null);
  const keys = (except?: string) => data.features.filter(f => f.id !== except).map(f => f.key);
  const save = (record: MobileAppFeature | null) => (fields: FeatureFields) => ask(record
    ? { title: text('Save feature switch', 'Hifadhi swichi'), version: record.version, done: text('Feature switch updated.', 'Swichi imesasishwa.'), run: c => updateFeature(record.id, fields, { version: record.version, reason: c.reason }, c.idempotencyKey) }
    : { title: text('Add feature switch', 'Ongeza swichi'), version: 0, done: text('Feature switch added.', 'Swichi imeongezwa.'), run: c => createFeature(fields, c.reason, c.idempotencyKey) });
  const platformLabel = { all: text('iOS and Android', 'iOS na Android'), ios: 'iOS', android: 'Android' };
  return <Panel title={text('Feature switches', 'Swichi za vipengele')} className="mobile-panel mobile-wide">
    <div className="mobile-heading-row">
      <p className="mobile-lead">{text('Remote on and off switches the app checks before showing a feature.', 'Swichi ambazo programu hukagua kabla ya kuonyesha kipengele.')}</p>
      {canManage && editing === null && <Button kind="secondary" icon="add" onClick={() => setEditing('new')}>{text('New switch', 'Swichi mpya')}</Button>}
    </div>
    {editing === 'new' && <FeatureEditor record={null} text={text} taken={keys()} onCancel={() => setEditing(null)} onSave={save(null)}/>}
    {data.features.length === 0 && editing !== 'new' ? <p className="mobile-empty">{text('No feature switches yet.', 'Hakuna swichi bado.')}</p>
      : <ul className="mobile-list" aria-label={text('Feature switches', 'Swichi za vipengele')}>
        {data.features.map(f => <li key={f.id} className="mobile-item">
          {editing !== 'new' && editing?.id === f.id ? <FeatureEditor record={f} text={text} taken={keys(f.id)} onCancel={() => setEditing(null)} onSave={save(f)}/> : <>
            <div className="mobile-item-main">
              <div className="mobile-item-title"><strong>{f.name}</strong><code>{f.key}</code><StatusBadge status={f.enabled ? 'success' : 'neutral'} label={f.enabled ? text('On', 'Imewashwa') : text('Off', 'Imezimwa')}/></div>
              {f.description && <p>{f.description}</p>}
              <p className="mobile-meta">{[platformLabel[f.platforms], f.min_app_version ? `${text('needs', 'inahitaji')} ≥ ${f.min_app_version}` : ''].filter(Boolean).join(' · ')}</p>
            </div>
            {canManage && <div className="mobile-item-actions">
              <Button kind="ghost" onClick={() => ask({ title: f.enabled ? text(`Turn off ${f.name}`, `Zima ${f.name}`) : text(`Turn on ${f.name}`, `Washa ${f.name}`), version: f.version,
                done: f.enabled ? text(`${f.name} is now off in the app.`, `${f.name} imezimwa.`) : text(`${f.name} is now on in the app.`, `${f.name} imewashwa.`),
                run: c => updateFeature(f.id, { ...featureFields(f), enabled: !f.enabled }, { version: f.version, reason: c.reason }, c.idempotencyKey) })}>{f.enabled ? text('Turn off…', 'Zima…') : text('Turn on…', 'Washa…')}</Button>
              <Button kind="ghost" onClick={() => setEditing(f)}>{text('Edit', 'Hariri')}</Button>
              <Button kind="ghost" className="mobile-remove" onClick={() => ask({ title: text(`Remove ${f.name}`, `Ondoa ${f.name}`), version: f.version, danger: true, done: text('Feature switch removed.', 'Swichi imeondolewa.'),
                run: c => removeFeature(f.id, { version: f.version, reason: c.reason }, c.idempotencyKey) })}>{text('Remove…', 'Ondoa…')}</Button>
            </div>}
          </>}
        </li>)}
      </ul>}
  </Panel>;
}

/** Mobile app remote configuration: the same records the website's Super Admin section edits and the app reads at launch. */
export function MobileAppSettings() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text: Text = (en, translation) => sw ? translation : en;
  const { session, clear } = useStaffSession();
  const client = useQueryClient();
  const canRead = !!session?.permissions.includes('settings.read');
  const query = useQuery({ queryKey: ['mobile-app'], queryFn: ({ signal }) => loadMobileApp(signal), enabled: canRead, retry: false });
  const [pending, setPending] = useState<Request | null>(null);
  const [authorization, setAuthorization] = useState<{ request: Request; command: ConfirmedCommand } | null>(null);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const expired = query.error instanceof StaffAuthError && [401, 419].includes(query.error.status);
  useEffect(() => { if (expired) clear(); }, [expired, clear]);
  const data = query.data;
  const canManage = !!data?.can_manage && !!session?.permissions.includes('settings.manage');
  const explain = (error: unknown) => error instanceof StaffAuthError && error.status === 409
    ? text('Someone else changed these settings first, or that key is taken. Nothing was saved. Reload to see the latest version.', 'Mtu mwingine amebadilisha kwanza, au ufunguo umeshatumika. Hakuna kilichohifadhiwa. Pakia upya.')
    : error instanceof StaffAuthError && error.status === 422 ? text('The server rejected a value. Check the fields and try again.', 'Seva imekataa thamani. Hakiki sehemu na ujaribu tena.')
      : error instanceof StaffAuthError && error.status === 403 ? text('You do not have permission to change the mobile app settings.', 'Huna ruhusa ya kubadilisha mipangilio ya programu.')
        : text('The change could not be confirmed. No automatic retry was made. Reload before trying again.', 'Mabadiliko hayakuthibitishwa. Pakia upya kabla ya kujaribu tena.');
  const ask: Ask = request => { setNotice(''); setFailure(''); setPending(request); };
  const run = async ({ request, command }: { request: Request; command: ConfirmedCommand }) => {
    const saved = await request.run(command);
    client.setQueryData(['mobile-app'], saved);
    setNotice(request.done);
  };

  if (!canRead) return <Panel title={text('Mobile app settings unavailable', 'Mipangilio ya programu haipatikani')}><p>{text('You need permission to view system settings.', 'Unahitaji ruhusa kuona mipangilio ya mfumo.')}</p></Panel>;
  if (query.isPending) return <Panel title={text('Loading mobile app settings', 'Inapakia mipangilio ya programu')}><p role="status">{text('Retrieving the current configuration…', 'Inapata usanidi wa sasa…')}</p></Panel>;
  if (query.error || !data) return <Panel title={text('Mobile app settings unavailable', 'Mipangilio ya programu haipatikani')}><p role="alert">{explain(query.error)}</p><Button kind="secondary" onClick={() => void query.refetch()}>{text('Try again', 'Jaribu tena')}</Button></Panel>;
  return <div className="mobile-app-settings">
    <p className="settings-lead">{text('What the RAVU app reads at launch. These are the same settings as the website’s Mobile app section; changes reach the app on its next launch.', 'Kile programu ya RAVU husoma inapofunguliwa. Ni mipangilio ileile ya sehemu ya Programu kwenye tovuti.')}</p>
    {!canManage && <p className="access-notice">{text('View only. Changing these settings needs the settings.manage permission.', 'Kusoma tu. Kubadilisha kunahitaji ruhusa ya settings.manage.')}</p>}
    {notice && <ActionToast message={notice}/>}
    {failure && <ActionToast kind="error" message={failure} action={<Button kind="secondary" onClick={() => { setFailure(''); void query.refetch(); }}>{text('Reload', 'Pakia upya')}</Button>}/>}
    <div className="mobile-layout" key={data.version}>
      <MaintenancePanel data={data} canManage={canManage} text={text} ask={ask} sw={sw}/>
      <VersionsPanel data={data} canManage={canManage} text={text} ask={ask}/>
      <AnnouncementsPanel key={data.announcements.map(a => `${a.id}:${a.version}`).join()} data={data} canManage={canManage} text={text} ask={ask} sw={sw}/>
      <FeaturesPanel key={data.features.map(f => `${f.id}:${f.version}`).join()} data={data} canManage={canManage} text={text} ask={ask}/>
      <SupportPanel data={data} canManage={canManage} text={text} ask={ask}/>
    </div>
    <p className="settings-meta">{text('Revision', 'Marekebisho')} {data.revision}{data.updated_at ? ` · ${text('Last changed', 'Ilibadilishwa')} ${formatTime(data.updated_at, sw)}` : ` · ${text('Using defaults', 'Inatumia chaguo-msingi')}`}</p>
    {pending && <ConfirmDialog title={pending.title} version={pending.version} currentVersion={pending.version} canConfirm={canManage} confirmKind={pending.danger ? 'danger' : 'primary'} onCancel={() => setPending(null)}
      onConfirm={command => new Promise<void>(resolve => { setAuthorization({ request: pending, command }); setPending(null); resolve(); })}/>}
    {authorization && <CriticalActionDialog action="settings.manage" contextKey={JSON.stringify([authorization.request.title, authorization.request.version, authorization.command.idempotencyKey])}
      actionLabel={text('Change mobile app settings', 'Badilisha mipangilio ya programu')} onCancel={() => setAuthorization(null)}
      onVerified={() => { const selected = authorization; setAuthorization(null); void run(selected).catch(error => { setFailure(explain(error)); if (error instanceof StaffAuthError && [401, 419].includes(error.status)) clear(); }); }}/>}
  </div>;
}
