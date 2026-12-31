import { ActionToast } from '../../design/ActionToast';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { createBusinessType, updateBusinessType, updatePartnerCategory, type BusinessType, type PartnerCategory } from '../../api/partners';
import { Button } from '../../design/components';
import { failureMessage, useCopy } from './partner-copy';
import { Select } from '../../design/Select';

/** One idempotency key per distinct command, so a retried save of the same values is not applied twice. */
function useCommandKey() {
  const key = useRef<{ fingerprint: string; id: string } | null>(null);
  return (command: object) => {
    const fingerprint = JSON.stringify(command);
    if (key.current?.fingerprint !== fingerprint) key.current = { fingerprint, id: crypto.randomUUID() };
    return key.current.id;
  };
}

/** Modal shell shared by the business type forms: title, fields, reason, confirmation and actions. */
function AuditedDialog({ title, confirmLabel, submitLabel, busy, failure, reason, onReason, confirmed, onConfirmed, errors, onCancel, onSubmit, children }: {
  title: string; confirmLabel: string; submitLabel: string; busy: boolean; failure: string; reason: string; onReason: (value: string) => void;
  confirmed: boolean; onConfirmed: (value: boolean) => void; errors: { reason?: string | undefined; confirmed?: string | undefined };
  onCancel: () => void; onSubmit: () => void; children: ReactNode;
}) {
  const { text } = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  return createPortal(<dialog ref={dialog} aria-labelledby={`${id}-title`} className="confirm-dialog category-dialog" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form noValidate className="partner-step" onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (!busy) onSubmit(); }}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
      <label htmlFor={`${id}-reason`}>{text('Reason · audited', 'Sababu · inakaguliwa')}
        <textarea id={`${id}-reason`} value={reason} onChange={event => onReason(event.target.value)} maxLength={2000} disabled={busy} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? `${id}-reason-error` : undefined}/>
        {errors.reason && <span id={`${id}-reason-error`} role="alert">{errors.reason}</span>}</label>
      <label className="partner-check"><input type="checkbox" checked={confirmed} onChange={event => onConfirmed(event.target.checked)} disabled={busy}/>{confirmLabel}</label>
      {errors.confirmed && <span role="alert">{errors.confirmed}</span>}
      {failure && <ActionToast kind="error" message={failure}/>}
      <div className="dialog-actions">
        <Button type="button" kind="secondary" disabled={busy} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>
        <Button type="submit" disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : submitLabel}</Button>
      </div>
    </form>
  </dialog>, document.body);
}

/**
 * Audited form that adds a business type (shown as a category, e.g. Health & Welfare) or, given one, renames it and
 * changes its optional benefits lines.
 */
export function AddBusinessTypeDialog({ type, onCancel, onAdded }: { type?: BusinessType; onCancel: () => void; onAdded: (type: BusinessType) => void }) {
  const { text } = useCopy();
  const client = useQueryClient();
  const keyFor = useCommandKey();
  const id = useId();
  const [values, setValues] = useState({ name: type?.name ?? '', name_sw: type?.name_sw ?? '', benefits: type?.benefits ?? '', benefits_sw: type?.benefits_sw ?? '', reason: '', confirmed: false });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const required = text('Required.', 'Inahitajika.');
    const found: typeof errors = {};
    if (!values.name.trim()) found.name = required;
    if (!values.name_sw.trim()) found.name_sw = required;
    if (values.reason.trim().length < 10) found.reason = text('Enter at least 10 characters.', 'Weka angalau herufi 10.');
    if (!values.confirmed) found.confirmed = text('Confirm before saving.', 'Thibitisha kabla ya kuhifadhi.');
    setErrors(found);
    if (Object.keys(found).length) return;
    const fields = { name: values.name.trim(), name_sw: values.name_sw.trim(), benefits: values.benefits.trim() || null, benefits_sw: values.benefits_sw.trim() || null,
      reason: values.reason.trim(), confirmed: true as const };
    setBusy(true); setFailure('');
    try {
      const saved = type
        ? await updateBusinessType(type.id, { ...fields, version: type.version }, keyFor({ ...fields, id: type.id, version: type.version }))
        : await createBusinessType(fields, keyFor(fields));
      await client.invalidateQueries({ queryKey: ['business-types'] });
      onAdded(saved);
    } catch (error) {
      setFailure(failureMessage(error, text));
    } finally { setBusy(false); }
  };
  const input = (name: 'name' | 'name_sw', label: string) => <label htmlFor={`${id}-${name}`}>{label}
    <input id={`${id}-${name}`} value={values[name]} onChange={event => setValues(current => ({ ...current, [name]: event.target.value }))} maxLength={60} disabled={busy}
      aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}/>
    {errors[name] && <span id={`${id}-${name}-error`} role="alert">{errors[name]}</span>}</label>;
  const benefits = (name: 'benefits' | 'benefits_sw', label: string) => <label htmlFor={`${id}-${name}`}>{label}
    <textarea id={`${id}-${name}`} rows={2} value={values[name]} onChange={event => setValues(current => ({ ...current, [name]: event.target.value }))} maxLength={255} disabled={busy}
      placeholder={name === 'benefits' ? text('For example: Maintenance & spare parts.', 'Kwa mfano: Matengenezo na vipuri.') : undefined}/></label>;
  return <AuditedDialog title={type ? text(`Update ${type.name}`, `Sasisha ${type.name_sw}`) : text('Add category', 'Ongeza kundi')}
    submitLabel={type ? text('Save changes', 'Hifadhi mabadiliko') : text('Add category', 'Ongeza kundi')}
    confirmLabel={type ? text('Riders and partners will see the new names and benefits.', 'Madereva na washirika wataona majina na manufaa mapya.') : text('I checked this category is not already listed.', 'Nimehakiki kundi hili halipo tayari.')}
    busy={busy} failure={failure} errors={errors} reason={values.reason} onReason={reason => setValues(current => ({ ...current, reason }))}
    confirmed={values.confirmed} onConfirmed={confirmed => setValues(current => ({ ...current, confirmed }))} onCancel={onCancel} onSubmit={() => void submit()}>
    {input('name', text('Name in English', 'Jina kwa Kiingereza'))}
    {input('name_sw', text('Name in Swahili', 'Jina kwa Kiswahili'))}
    {benefits('benefits', text('Member benefits in English · optional', 'Manufaa kwa wanachama kwa Kiingereza · hiari'))}
    {benefits('benefits_sw', text('Member benefits in Swahili · optional', 'Manufaa kwa wanachama kwa Kiswahili · hiari'))}
  </AuditedDialog>;
}

/** Audited form that links a partner category to a business type, or moves it to another one. */
export function ChangeBusinessTypeDialog({ category, types, onCancel, onChanged }: {
  category: PartnerCategory; types: BusinessType[]; onCancel: () => void; onChanged: (category: PartnerCategory) => void;
}) {
  const { text, sw } = useCopy();
  const client = useQueryClient();
  const keyFor = useCommandKey();
  const id = useId();
  const [typeId, setTypeId] = useState(category.business_type_id ?? '');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<{ type?: string; reason?: string; confirmed?: string }>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const name = sw && category.name_sw ? category.name_sw : category.name;
  const submit = async () => {
    const found: typeof errors = {};
    if (!typeId) found.type = text('Choose a category.', 'Chagua kundi.');
    else if (typeId === category.business_type_id) found.type = text('Choose a different category.', 'Chagua kundi tofauti.');
    if (reason.trim().length < 10) found.reason = text('Enter at least 10 characters.', 'Weka angalau herufi 10.');
    if (!confirmed) found.confirmed = text('Confirm before saving.', 'Thibitisha kabla ya kuhifadhi.');
    setErrors(found);
    if (Object.keys(found).length) return;
    const command = { business_type_id: typeId, version: category.version, reason: reason.trim(), confirmed: true as const };
    setBusy(true); setFailure('');
    try {
      const updated = await updatePartnerCategory(category.id, command, keyFor(command));
      await client.invalidateQueries({ queryKey: ['partner-categories'] });
      onChanged(updated);
    } catch (error) {
      setFailure(failureMessage(error, text));
    } finally { setBusy(false); }
  };
  return <AuditedDialog title={category.business_type_id ? text(`Change category of “${name}”`, `Badilisha kundi la “${name}”`) : text(`Put “${name}” in a category`, `Weka “${name}” kwenye kundi`)}
    submitLabel={text('Save category', 'Hifadhi kundi')} confirmLabel={text('Partners of this business type will be listed under the new category.', 'Washirika wa aina hii ya biashara wataorodheshwa chini ya kundi jipya.')}
    busy={busy} failure={failure} errors={errors} reason={reason} onReason={setReason} confirmed={confirmed} onConfirmed={setConfirmed} onCancel={onCancel} onSubmit={() => void submit()}>
    <label htmlFor={`${id}-type`}>{text('Category', 'Kundi')}
      <Select id={`${id}-type`} value={typeId} onChange={event => setTypeId(event.target.value)} disabled={busy} aria-invalid={!!errors.type} aria-describedby={errors.type ? `${id}-type-error` : undefined}>
        <option value="" disabled>{text('Choose a category', 'Chagua kundi')}</option>
        {types.map(type => <option key={type.id} value={type.id}>{sw ? type.name_sw : type.name}</option>)}
      </Select>
      {errors.type && <span id={`${id}-type-error`} role="alert">{errors.type}</span>}</label>
  </AuditedDialog>;
}
