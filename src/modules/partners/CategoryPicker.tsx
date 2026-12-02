import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Combobox } from '@base-ui/react/combobox';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createPartnerCategory, loadPartnerCategories, type PartnerCategory } from '../../api/partners';
import { Button } from '../../design/components';
import { Icon } from '../../design/Icon';
import { failureMessage, useCopy, useExpiry } from './partner-copy';

type Option = { value: string; label: string; detail?: string | undefined; create?: true };
const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();

/**
 * Category choice for the partner form: one searchable field (base-ui Combobox) over the managed list,
 * pre-selected with the partner's current category. Staff who may manage partners get an
 * "Add “…” as a new category" option for whatever they typed, which opens the audited add form pre-filled.
 * A legacy value missing from the list stays selected so opening an older partner never silently changes it.
 */
export function CategoryPicker({ id, value, onChange, invalid, describedBy, disabled, canAdd }: {
  id: string; value: string; onChange: (value: string) => void; invalid: boolean; describedBy?: string | undefined; disabled: boolean; canAdd: boolean;
}) {
  const { text, sw } = useCopy();
  const [adding, setAdding] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const result = useQuery({ queryKey: ['partner-categories'], queryFn: ({ signal }) => loadPartnerCategories(signal), retry: false });
  useExpiry(result.error);
  const options = useMemo<Option[]>(() => {
    const list = (result.data ?? []).map(category => ({ value: category.name, label: sw && category.name_sw ? category.name_sw : category.name, detail: sw ? category.name : category.name_sw ?? undefined }));
    return value && !list.some(option => option.value === value) ? [{ value, label: value, detail: sw ? 'Haipo kwenye orodha' : 'Not in the managed list' }, ...list] : list;
    // Keep option identity stable between renders: a new selected object makes the combobox reset what was typed.
  }, [result.data, sw, value]);
  const selected = useMemo(() => options.find(option => option.value === value) ?? null, [options, value]);
  const typed = query.trim();
  // Offer "Add …" only for text that is not already a category in either language.
  const exists = options.some(option => fold(option.label) === fold(typed) || fold(option.value) === fold(typed) || (option.detail && fold(option.detail) === fold(typed)));
  const items: Option[] = canAdd && typed && !exists && typed !== selected?.label ? [...options, { value: `create:${typed}`, label: typed, create: true }] : options;
  // While the field just shows the current choice, list every category; filter once the user types something else.
  const matches = (option: Option, search: string) => !!option.create || !search.trim() || search === selected?.label || [option.label, option.value, option.detail ?? ''].some(part => fold(part).includes(fold(search)));
  return <>
    <Combobox.Root<Option> items={items} value={selected} disabled={disabled || result.isPending}
      isItemEqualToValue={(item, current) => item.value === current.value} itemToStringLabel={option => option.label}
      filter={(option, search) => matches(option, search)} onInputValueChange={next => setQuery(next)}
      onValueChange={option => { if (option?.create) { setAdding(option.label); return; } onChange(option?.value ?? ''); }}>
      <div className="category-combobox" data-invalid={invalid || undefined}>
        <Combobox.Input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder={result.isPending ? text('Loading categories…', 'Inapakia aina…') : canAdd ? text('Search or add a category', 'Tafuta au ongeza aina') : text('Search categories', 'Tafuta aina')}/>
        <Combobox.Trigger className="category-combobox-trigger" aria-label={text('Show categories', 'Onyesha aina')}><svg className="category-combobox-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg></Combobox.Trigger>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} className="category-combobox-positioner">
          <Combobox.Popup className="category-combobox-popup">
            <Combobox.Empty className="category-combobox-empty">{typed ? text(`No category matches “${typed}”.`, `Hakuna aina inayolingana na “${typed}”.`) : text('No categories yet.', 'Bado hakuna aina.')}</Combobox.Empty>
            <Combobox.List className="category-combobox-list">
              {(option: Option) => option.create
                ? <Combobox.Item key={option.value} value={option} className="category-combobox-item is-create"><svg className="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"/></svg><span>{text(`Add “${option.label}” as a new category`, `Ongeza “${option.label}” kama aina mpya`)}</span></Combobox.Item>
                : <Combobox.Item key={option.value} value={option} className="category-combobox-item"><Combobox.ItemIndicator className="category-combobox-check"><Icon name="check" size={16}/></Combobox.ItemIndicator><span className="category-combobox-label">{option.label}{option.detail && <small>{option.detail}</small>}</span></Combobox.Item>}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
    {result.isError && <span role="alert">{text('Categories could not be loaded. Reload to try again.', 'Aina hazikupakiwa. Pakia tena ujaribu.')}</span>}
    {adding !== null && <AddCategoryDialog initialName={adding} onCancel={() => setAdding(null)} onAdded={category => { setAdding(null); onChange(category.name); }}/>}
  </>;
}

function AddCategoryDialog({ initialName, onCancel, onAdded }: { initialName: string; onCancel: () => void; onAdded: (category: PartnerCategory) => void }) {
  const { text } = useCopy();
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef<{ fingerprint: string; id: string } | null>(null);
  const id = useId();
  const [values, setValues] = useState({ name: initialName, name_sw: '', reason: '', confirmed: false });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  const set = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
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
    if (values.reason.trim().length < 10) found.reason = text('Enter at least 10 characters.', 'Weka angalau herufi 10.');
    if (!values.confirmed) found.confirmed = text('Confirm before saving.', 'Thibitisha kabla ya kuhifadhi.');
    setErrors(found);
    if (Object.keys(found).length) return;
    const command = { name: values.name.trim(), name_sw: values.name_sw.trim(), reason: values.reason.trim(), confirmed: true as const };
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
      {input('name', text('Name in English', 'Jina kwa Kiingereza'))}
      {input('name_sw', text('Name in Swahili', 'Jina kwa Kiswahili'))}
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
