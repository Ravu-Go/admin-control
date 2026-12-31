import { ActionToast } from './ActionToast';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useOwnerAuthority } from '../app/StaffAuthority';
import { ConfirmCancelled, confirmFailure } from './confirm-failure';
import { Icon } from './Icon';
import { RollingNumber } from './RollingNumber';

export type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';
/** primary: the page's one main action. secondary: everything else. ghost: low-emphasis row actions. danger: destructive confirmations in dialogs only. */
export function Button({ children, kind = 'primary', icon, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; icon?: string }) {
  return <button type="button" className={`button ${kind} ${className}`.trim()} data-variant={kind} {...props}>{icon && <Icon name={icon} size={16}/>}{children}</button>;
}
/** Secondary guidance behind an info icon: shown on hover, keyboard focus or tap; Escape or leaving hides it. Screen readers get it as the button's description. */
export function InfoTip({ children, label }: { children: ReactNode; label?: string }) {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState({ left: 16, top: 0 });
  const place = useCallback(() => {
    if (!trigger.current || !bubble.current) return;
    const anchor = trigger.current.getBoundingClientRect();
    const size = bubble.current.getBoundingClientRect();
    const left = Math.max(16, Math.min(anchor.left + anchor.width / 2 - size.width / 2, window.innerWidth - size.width - 16));
    const below = anchor.bottom + 8;
    const top = below + size.height <= window.innerHeight - 16 ? below : Math.max(16, anchor.top - size.height - 8);
    setPosition({ left, top });
  }, []);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, place]);
  return <span className={`info-tip${open ? ' is-open' : ''}`} onMouseEnter={() => { place(); setOpen(true); }} onMouseLeave={() => { if (!trigger.current?.matches(':focus-visible')) setOpen(false); }}>
    <button ref={trigger} type="button" className="info-tip-trigger" aria-label={label ?? t('moreInfo')} aria-describedby={id} aria-expanded={open}
      onFocus={() => { if (trigger.current?.matches(':focus-visible')) { place(); setOpen(true); } }}
      onClick={() => { place(); setOpen(true); }} onBlur={() => setOpen(false)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } }}>
      <Icon name="info" size={16}/>
    </button>
    <span ref={bubble} role="tooltip" id={id} className="info-tip-bubble" style={position}>{children}</span>
  </span>;
}
export function Panel({ title, description, info, children, className = '', showDescription = false }: { title: string; description?: string; info?: ReactNode; children: ReactNode; className?: string; showDescription?: boolean }) {
  const id = useId();
  const { t } = useTranslation();
  // Explanations live behind the heading's info icon so the page itself stays clean.
  // showDescription keeps figures and state messages on the page; everything else is explanation.
  const tip = !showDescription && description;
  const help = tip && info ? <><p>{description}</p>{typeof info === 'string' ? <p>{info}</p> : info}</> : tip ? description : info;
  return <section className={`panel ${className}`} aria-labelledby={id}>{help ? <div className="panel-heading"><h2 id={id}>{title}</h2><InfoTip label={`${t('moreInfo')}: ${title}`}>{help}</InfoTip></div> : <h2 id={id}>{title}</h2>}{showDescription && description && <p className="panel-description">{description}</p>}{children}</section>;
}
/** An explanation shown behind an info icon instead of as text on the page. */
export function Hint({ children, label }: { children: ReactNode; label?: string }) {
  return <span className="hint">{label && <span className="hint-label">{label}</span>}<InfoTip {...(label ? { label } : {})}>{children}</InfoTip></span>;
}
/** Stat card: settles in with a staggered spring, rolls its digits, and can carry an icon tile (bento motion). */
export function KpiCard({ label, value, detail, context, icon, tone }: { label: string; value: string | null; detail: string; context: string; icon?: string | undefined; tone?: 'blue' | 'green' | 'amber' | 'red' | undefined }) {
  return <section className={`kpi-card${icon ? ' has-icon' : ''}${tone ? ` tone-${tone}` : ''}`} aria-label={label}><span>{label}</span><small>{context}</small><strong>{value === null ? '—' : <RollingNumber value={value}/>}</strong><p>{detail}</p>
    {icon && <span className="kpi-icon" aria-hidden="true"><Icon name={icon} size={18}/></span>}</section>;
}
export function StatusBadge({ status, label }: { status: 'success' | 'pending' | 'danger' | 'neutral'; label: string }) {
  return <span className={`status-badge ${status}`}><Icon name={status === 'success' ? 'check' : status === 'danger' ? 'alert' : status === 'pending' ? 'clock' : 'doc'} size={16}/>{label}</span>;
}
export function Timeline({ items }: { items: { id: string; title: string; detail: string; dateTime: string }[] }) {
  return <ol className="timeline">{items.map(item => <li key={item.id}><Icon name="check" size={18}/><div><strong>{item.title}</strong><p>{item.detail}</p><time dateTime={item.dateTime}>{new Intl.DateTimeFormat('en-TZ', { timeZone: 'Africa/Dar_es_Salaam', hour: '2-digit', minute: '2-digit' }).format(new Date(item.dateTime))} EAT</time></div></li>)}</ol>;
}
export function BilingualPreview({ copy, reviews }: { copy: { en: string; sw: string }; reviews: { en: boolean; sw: boolean } }) {
  const { t } = useTranslation();
  return <section className="bilingual" aria-label={t('bilingual')}>{(['en','sw'] as const).map(language => <div key={language} lang={language}><strong>{language.toUpperCase()}</strong><p>{copy[language]}</p><StatusBadge status={reviews[language] ? 'success' : 'pending'} label={t(reviews[language] ? 'reviewed' : 'unreviewed')}/></div>)}</section>;
}
export function EvidencePanel({ label, onOpen }: { label: string; onOpen?: () => void }) {
  const { t } = useTranslation();
  return <Panel title={t('details')}><div className="evidence-placeholder"><Icon name="doc" size={40}/><strong>{label}</strong></div><Button kind="secondary" disabled={!onOpen} onClick={onOpen}>{t('evidenceOpen')}</Button>{!onOpen && <p>{t('evidenceUnavailable')}</p>}</Panel>;
}
export function KeyboardHints({ hints }: { hints: { keys: string; action: string }[] }) {
  const { t } = useTranslation();
  return <ul className="keyboard-hints" aria-label={t('keyboard')}>{hints.map(({ keys, action }) => <li key={keys}><kbd>{keys}</kbd> {action}</li>)}</ul>;
}

export interface ConfirmedCommand { version: number; reason: string; confirmed: true; idempotencyKey: string }
export function ConfirmDialog({ title, description, version, currentVersion, canConfirm = false, reasonOptional = false, reasonLimit = 2000, initialReason = '', confirmKind = 'primary', compact, onCancel, onConfirm }: {
  title: string; /** Short layout with its own wording, for a routine action that needs little explanation. */ compact?: { reason: string; check: string; confirm: string }; /** What will happen, shown under the title and read with it. */ description?: ReactNode; version: number; currentVersion: number; canConfirm?: boolean; reasonOptional?: boolean; reasonLimit?: number; initialReason?: string; confirmKind?: ButtonKind; onCancel: () => void; onConfirm: (command: ConfirmedCommand) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const optional = useOwnerAuthority() && reasonOptional;
  const dialog = useRef<HTMLDialogElement>(null);
  const [openedVersion] = useState(version);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const submission = useRef<{ fingerprint: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const id = useId();
  const schema = z.object({ reason: z.string().trim().min(optional ? 0 : 6, t('reasonError')).max(reasonLimit), confirmed: z.boolean().refine(value => value, t('confirmedError')) });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { reason: initialReason, confirmed: false } });
  const stale = currentVersion !== openedVersion;
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  const confirmValues = async (values: { reason: string; confirmed: boolean }) => {
    if (!canConfirm || stale || inFlight.current) return;
    inFlight.current = true;
    setFailure(null);
    const fingerprint = JSON.stringify([openedVersion, values.reason]);
    if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, id: crypto.randomUUID() };
    try { await onConfirm({ version: openedVersion, reason: values.reason, confirmed: true, idempotencyKey: submission.current.id }); } catch (error) { if (!(error instanceof ConfirmCancelled)) setFailure({ error }); } finally { inFlight.current = false; }
  };
  return <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined} onCancel={event => { event.preventDefault(); if (!inFlight.current) onCancel(); }} className={`confirm-dialog${compact ? ' compact' : ''}`}>
    <form noValidate onSubmit={event => void form.handleSubmit(confirmValues)(event)} onKeyDown={event => { if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); event.currentTarget.requestSubmit(); } }}>
      <h2 id={`${id}-title`}>{title}</h2>
      {description && <div id={`${id}-description`}>{description}</div>}
      {!canConfirm && <p role="alert">{t('permissionDenied')}</p>}{stale && <p role="alert">{t('stale')}</p>}
      <label htmlFor={`${id}-reason`}>{optional ? (i18n.resolvedLanguage?.startsWith('sw') ? 'Maelezo · hiari' : 'Note · optional') : compact?.reason ?? t('reason')}</label><textarea className="resize-none" disabled={form.formState.isSubmitting} id={`${id}-reason`} maxLength={reasonLimit} {...form.register('reason')} aria-required={compact ? !optional : undefined} aria-invalid={!!form.formState.errors.reason} aria-describedby={form.formState.errors.reason ? `${id}-reason-error` : undefined}/>
      {form.formState.errors.reason && <p id={`${id}-reason-error`} role="alert">{form.formState.errors.reason.message}</p>}
      <label className="checkbox"><input type="checkbox" disabled={form.formState.isSubmitting} {...form.register('confirmed')}/>{compact?.check ?? t('confirmCheck')}</label>
      {form.formState.errors.confirmed && <p role="alert">{form.formState.errors.confirmed.message}</p>}
      {failure && <ActionToast kind="error" message={confirmFailure(failure.error, !!i18n.resolvedLanguage?.startsWith('sw')) ?? t('confirmFailed')}/>}
      <div className="dialog-actions"><Button kind="secondary" disabled={form.formState.isSubmitting} onClick={()=>{if(!inFlight.current)onCancel();}}>{t('cancel')}</Button><Button type="submit" kind={confirmKind} disabled={!canConfirm || stale || form.formState.isSubmitting}>{form.formState.isSubmitting ? t('submitted') : compact?.confirm ?? t('confirm')}</Button></div>
    </form>
  </dialog>;
}

export function MaskedField({ label, maskedValue, version, currentVersion, canRequest = false, onRequest }: { label: string; maskedValue: string; version: number; currentVersion: number; canRequest?: boolean; onRequest?: (command: ConfirmedCommand) => Promise<void> }) {
  const { t } = useTranslation();
  const [requesting, setRequesting] = useState(false);
  return <div className="masked-field"><span>{label}</span><strong>{maskedValue}</strong><Button kind="secondary" disabled={!canRequest || !onRequest} onClick={() => setRequesting(true)}>{t('reveal')}</Button><p>{t('privacyNotice')}</p>
    {requesting && <ConfirmDialog title={t('purpose')} version={version} currentVersion={currentVersion} canConfirm={canRequest} onCancel={() => setRequesting(false)} onConfirm={async command => { await onRequest?.(command); setRequesting(false); }}/>}</div>;
}
