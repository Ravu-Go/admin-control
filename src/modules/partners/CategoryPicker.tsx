import { useMemo, useState } from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { useQuery } from '@tanstack/react-query';
import { loadBusinessTypes, loadPartnerCategories } from '../../api/partners';
import { AddCategoryDialog } from './AddCategoryDialog';
import { Icon } from '../../design/Icon';
import { useCopy, useExpiry } from './partner-copy';

type Option = { value: string; label: string; detail?: string | undefined; create?: true };
const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();

/**
 * Category choice for the partner form: one searchable field (base-ui Combobox) over the managed list,
 * pre-selected with the partner's current category. Each option names its business type and the list runs type by type,
 * so typing a business type (e.g. "Health") narrows to its categories. Staff who may manage partners get an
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
  const types = useQuery({ queryKey: ['business-types'], queryFn: ({ signal }) => loadBusinessTypes(signal), retry: false });
  useExpiry(result.error);
  const options = useMemo<Option[]>(() => {
    const byId = new Map((types.data ?? []).map(type => [type.id, sw ? type.name_sw : type.name]));
    const typeOf = (id: string | null) => (id && byId.get(id)) || '';
    const list = [...(result.data ?? [])]
      .sort((a, b) => { const left = typeOf(a.business_type_id), right = typeOf(b.business_type_id);
        return left !== right ? (!left ? 1 : !right ? -1 : left.localeCompare(right)) : a.name.localeCompare(b.name); })
      .map(category => ({ value: category.name, label: sw && category.name_sw ? category.name_sw : category.name,
        detail: [typeOf(category.business_type_id), sw ? category.name : category.name_sw].filter(Boolean).join(' · ') || undefined }));
    return value && !list.some(option => option.value === value) ? [{ value, label: value, detail: sw ? 'Haipo kwenye orodha' : 'Not in the managed list' }, ...list] : list;
    // Keep option identity stable between renders: a new selected object makes the combobox reset what was typed.
  }, [result.data, types.data, sw, value]);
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
        <Combobox.Input id={id} aria-invalid={invalid} aria-describedby={describedBy} placeholder={result.isPending ? text('Loading business types…', 'Inapakia aina za biashara…') : canAdd ? text('Search or add a business type', 'Tafuta au ongeza aina ya biashara') : text('Search business types', 'Tafuta aina za biashara')}/>
        <Combobox.Trigger className="category-combobox-trigger" aria-label={text('Show business types', 'Onyesha aina za biashara')}><svg className="category-combobox-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg></Combobox.Trigger>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} className="category-combobox-positioner">
          <Combobox.Popup className="category-combobox-popup">
            <Combobox.Empty className="category-combobox-empty">{typed ? text(`No business type matches “${typed}”.`, `Hakuna aina ya biashara inayolingana na “${typed}”.`) : text('No business types yet.', 'Bado hakuna aina za biashara.')}</Combobox.Empty>
            <Combobox.List className="category-combobox-list">
              {(option: Option) => option.create
                ? <Combobox.Item key={option.value} value={option} className="category-combobox-item is-create"><svg className="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"/></svg><span>{text(`Add “${option.label}” as a new business type`, `Ongeza “${option.label}” kama aina mpya ya biashara`)}</span></Combobox.Item>
                : <Combobox.Item key={option.value} value={option} className="category-combobox-item"><Combobox.ItemIndicator className="category-combobox-check"><Icon name="check" size={16}/></Combobox.ItemIndicator><span className="category-combobox-label">{option.label}{option.detail && <small>{option.detail}</small>}</span></Combobox.Item>}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
    {result.isError && <span role="alert">{text('Business types could not be loaded. Reload to try again.', 'Aina za biashara hazikupakiwa. Pakia tena ujaribu.')}</span>}
    {adding !== null && <AddCategoryDialog initialName={adding} onCancel={() => setAdding(null)} onAdded={category => { setAdding(null); onChange(category.name); }}/>}
  </>;
}
