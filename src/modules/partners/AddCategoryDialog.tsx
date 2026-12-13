import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createPartnerCategory, loadBusinessTypes, type PartnerCategory } from '../../api/partners';
import { Button } from '../../design/components';
import { failureMessage, useCopy, useExpiry } from './partner-copy';
import { Select } from '../../design/Select';

/**
 * The audited form that adds a partner category under a business type (English and Swahili names, reason, confirmation).
 * Shared by the partner form's category field and the Categories tab; kept apart from the picker so the
 * tab does not load the picker's combobox library.
 */
export function AddCategoryDialog({ initialName, initialTypeId = '', onCancel, onAdded }: { initialName: string; initialTypeId?: string; onCancel: () => void; onAdded: (category: PartnerCategory) => void }) {
  const { text, sw } = useCopy();
  const types = useQuery({ queryKey: ['business-types'], queryFn: ({ signal }) => loadBusinessTypes(signal), retry: false });
  useExpiry(types.error);
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef<{ fingerprint: string; id: string } | null>(null);
  const id = useId();
  const [values, setValues] = useState({ name: initialName, name_sw: '', business_type_id: initialTypeId, reason: '', confirmed: false });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  const set = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues(current => ({ ...current, [name]: event.target.type === 'checkbox' ? (event.target as HTMLInputElement).checked : event.target.value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Portalled out of the partner form's DOM, but React still bubbles submit through the component tree: stop it here.
    event.stopPropagation();
    if (busy) return;
    const required = text('Required.', 'Inahitajika.');
    const found: typeof errors = {};
    if (!values.name.trim()) found.name = required;
    if (!values.name_sw.trim()) found.name_sw = required;
    if (!values.business_type_id) found.business_type_id = text('Choose a business type.', 'Chagua aina ya biashara.');
    if (values.reason.trim().length < 10) found.reason = text('Enter at least 10 characters.', 'Weka angalau herufi 10.');
    if (!values.confirmed) found.confirmed = text('Confirm before saving.', 'Thibitisha kabla ya kuhifadhi.');
    setErrors(found);
    if (Object.keys(found).length) return;
    const command = { name: values.name.trim(), name_sw: values.name_sw.trim(), business_type_id: values.business_type_id, reason: values.reason.trim(), confirmed: true as const };
    const fingerprint = JSON.stringify(command);
    if (key.current?.fingerprint !== fingerprint) key.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setFailure('');
    try {
      const category = await createPartnerCategory(command, key.current.id);
      await client.invalidateQueries({ queryKey: ['partner-categories'] });
      onAdded(category);
    } catch (error) {
      setFailure(failureMessage(error, text));
    } finally { setBusy(false); }
  };
  const input = (name: 'name' | 'name_sw', label: string) => <label htmlFor={`${id}-${name}`}>{label}
    <input id={`${id}-${name}`} value={values[name]} onChange={set(name)} maxLength={60} disabled={busy} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}/>
    {errors[name] && <span id={`${id}-${name}-error`} role="alert">{errors[name]}</span>}</label>;
  // Portal to <body> so this form is never nested inside the partner form.
  return createPortal(<dialog ref={dialog} aria-labelledby={`${id}-title`} className="confirm-dialog category-dialog" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form noValidate onSubmit={event => void submit(event)} className="partner-step">
      <h2 id={`${id}-title`}>{text('Add partner category', 'Ongeza aina ya mshirika')}</h2>
      <label htmlFor={`${id}-type`}>{text('Business type', 'Aina ya biashara')}
        <Select id={`${id}-type`} value={values.business_type_id} onChange={set('business_type_id')} disabled={busy || types.isPending} aria-invalid={!!errors.business_type_id} aria-describedby={errors.business_type_id ? `${id}-type-error` : undefined}>
          <option value="" disabled>{types.isPending ? text('Loading business types…', 'Inapakia aina za biashara…') : text('Choose a business type', 'Chagua aina ya biashara')}</option>
          {(types.data ?? []).map(type => <option key={type.id} value={type.id}>{sw ? type.name_sw : type.name}</option>)}
        </Select>
        {errors.business_type_id && <span id={`${id}-type-error`} role="alert">{errors.business_type_id}</span>}
        {types.isError && <span role="alert">{text('Business types could not be loaded. Reload to try again.', 'Aina za biashara hazikupakiwa. Pakia tena ujaribu.')}</span>}</label>
      {input('name', text('Category name in English', 'Jina la aina kwa Kiingereza'))}
      {input('name_sw', text('Category name in Swahili', 'Jina la aina kwa Kiswahili'))}
      <label htmlFor={`${id}-reason`}>{text('Reason · audited', 'Sababu · inakaguliwa')}
        <textarea id={`${id}-reason`} value={values.reason} onChange={set('reason')} maxLength={2000} disabled={busy} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? `${id}-reason-error` : undefined}/>
        {errors.reason && <span id={`${id}-reason-error`} role="alert">{errors.reason}</span>}</label>
      <label className="partner-check"><input type="checkbox" checked={values.confirmed} onChange={set('confirmed')} disabled={busy}/>{text('I checked this category is not already listed.', 'Nimehakiki aina hii haipo tayari.')}</label>
      {errors.confirmed && <span role="alert">{errors.confirmed}</span>}
      {failure && <p role="alert">{failure}</p>}
      <div className="dialog-actions">
        <Button type="button" kind="secondary" disabled={busy} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>
        <Button type="submit" disabled={busy}>{busy ? text('Saving…', 'Inahifadhi…') : text('Add category', 'Ongeza aina')}</Button>
      </div>
    </form>
  </dialog>, document.body);
}
