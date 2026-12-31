import { ActionToast } from '../../design/ActionToast';
import { useRef, useState, lazy, Suspense } from 'react';
import { Controller, useFieldArray, useForm, useWatch, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createPartner, editPartner, type Partner, type PartnerCreate } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
// The picker pulls in base-ui's combobox; load it with the form, not with the console's first page.
const CategoryPicker = lazy(() => import('./CategoryPicker').then(module => ({ default: module.CategoryPicker })));
import { failureMessage, useCopy, type Text } from './partner-copy';

const digits = (value: string) => value.replace(/[\s-]/g, '');
const phone = /^\+255[67][0-9]{8}$/;

function schema(text: Text, editing: boolean, owner = false) {
  const required = text('Required.', 'Inahitajika.');
  const tin = text('Enter the nine-digit TIN.', 'Weka TIN yenye tarakimu tisa.');
  const location = z.object({
    id: z.string().optional(), label: z.string().trim().min(1, required).max(120), address: z.string().trim().min(1, required).max(255),
    area_code: z.string().trim().max(50), phone: z.string().trim().refine(value => value === '' || phone.test(value), text('Use +255 followed by nine digits.', 'Tumia +255 ikifuatiwa na tarakimu tisa.')),
    uses_business_tin: z.boolean(), tin: z.string(), uses_business_licence: z.boolean(), business_licence_number: z.string().trim().max(50), business_licence_expires_on: z.string(),
  }).superRefine((value, context) => {
    if (!value.uses_business_tin && !/^[0-9]{9}$/.test(digits(value.tin))) context.addIssue({ code: 'custom', path: ['tin'], message: tin });
    if (!value.uses_business_licence && !value.business_licence_number) context.addIssue({ code: 'custom', path: ['business_licence_number'], message: required });
    if (!value.uses_business_licence && !value.business_licence_expires_on) context.addIssue({ code: 'custom', path: ['business_licence_expires_on'], message: required });
  });
  return z.object({
    name: z.string().trim().min(1, required).max(255), category: z.string().trim().min(1, required).max(60),
    contact: z.string().trim().refine(value => (editing && value === '') || phone.test(value), text('Use +255 followed by nine digits.', 'Tumia +255 ikifuatiwa na tarakimu tisa.')),
    address: z.string().trim().min(1, required).max(255),
    consent_evidence_id: z.string().trim().max(100).regex(/^[A-Za-z0-9_.:-]*$/, text('Use an internal evidence ID, not personal data or a URL.', 'Tumia ID ya ushahidi wa ndani, si taarifa binafsi au kiungo.')),
    copy_en: z.string().trim().min(1, required).max(10000), copy_sw: z.string().trim().min(1, required).max(10000),
    tin: z.string().refine(value => /^[0-9]{9}$/.test(digits(value)), tin),
    business_licence_number: z.string().trim().min(1, required).max(50), business_licence_expires_on: z.string().min(1, required),
    primary: z.number().int().min(0),
    locations: z.array(location).min(1, text('Add at least one location.', 'Ongeza angalau eneo moja.')).max(50),
    reason: z.string().trim().min(owner ? 0 : 10, text('Enter at least 10 characters.', 'Weka angalau herufi 10.')).max(2000),
    confirmed: z.literal(true, { error: text('Confirm before saving.', 'Thibitisha kabla ya kuhifadhi.') }),
  });
}
type Values = z.infer<ReturnType<typeof schema>>;
type LocationValues = Values['locations'][number];

const blankLocation = (): LocationValues => ({ label: '', address: '', area_code: '', phone: '', uses_business_tin: true, tin: '', uses_business_licence: true, business_licence_number: '', business_licence_expires_on: '' });

function defaults(partner?: Partner): Values {
  if (!partner) return { name: '', category: '', contact: '', address: '', consent_evidence_id: '', copy_en: '', copy_sw: '', tin: '', business_licence_number: '',
    business_licence_expires_on: '', primary: 0, locations: [{ ...blankLocation(), label: 'Main location' }], reason: '', confirmed: false as unknown as true };
  return { name: partner.name, category: partner.category, contact: '', address: partner.address, consent_evidence_id: partner.consent_evidence_id ?? '',
    copy_en: partner.copy?.en ?? '', copy_sw: partner.copy?.sw ?? '', tin: partner.tin ?? '', business_licence_number: partner.business_licence_number ?? '',
    business_licence_expires_on: partner.business_licence_expires_on ?? '', primary: Math.max(0, partner.locations.findIndex(l => l.is_primary)),
    locations: partner.locations.map(l => ({ id: l.id, label: l.label, address: l.address, area_code: l.area_code ?? '', phone: '',
      uses_business_tin: l.uses_business_tin, tin: l.tin ?? '', uses_business_licence: l.uses_business_licence,
      business_licence_number: l.business_licence_number ?? '', business_licence_expires_on: l.business_licence_expires_on ?? '' })),
    reason: '', confirmed: false as unknown as true };
}

/** Build the exact command the API validates; shared values are sent as null so they are never stored twice. */
export function partnerCommand(values: Values, editing: boolean): Omit<PartnerCreate, 'confirmed' | 'reason'> & { contact?: string } {
  const locations = values.locations.map((l, index) => ({
    ...(l.id ? { id: l.id } : {}), label: l.label, address: l.address, area_code: l.area_code || null,
    // On edit a blank phone keeps the stored (masked) number for an existing location.
    ...(l.phone ? { phone: l.phone } : editing && l.id ? {} : { phone: null }),
    is_primary: index === values.primary,
    uses_business_tin: l.uses_business_tin, tin: l.uses_business_tin ? null : digits(l.tin),
    uses_business_licence: l.uses_business_licence,
    business_licence_number: l.uses_business_licence ? null : l.business_licence_number,
    business_licence_expires_on: l.uses_business_licence ? null : l.business_licence_expires_on,
  }));
  return { name: values.name, category: values.category, address: values.address, ...(values.contact ? { contact: values.contact } : {}),
    consent_evidence_id: values.consent_evidence_id || null, copy: { en: values.copy_en, sw: values.copy_sw }, tin: digits(values.tin),
    business_licence_number: values.business_licence_number, business_licence_expires_on: values.business_licence_expires_on, locations } as Omit<PartnerCreate, 'confirmed' | 'reason'> & { contact?: string };
}

export function PartnerForm({ partner, onSaved, onCancel }: { partner?: Partner; onSaved: (partner: Partner) => void; onCancel: () => void }) {
  const { text } = useCopy();
  const { clear, session } = useStaffSession();
  const editing = !!partner;
  const canAddCategory = !!session?.permissions.includes('marketplace.manage');
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema(text, editing, session?.is_super_admin === true)), defaultValues: defaults(partner) });
  const locations = useFieldArray({ control, name: 'locations' });
  const command = useRef<{ json: string; key: string } | null>(null);
  const [error, setError] = useState('');
  const submit = async (values: Values) => {
    const payload = { ...partnerCommand(values, editing), confirmed: true as const, reason: values.reason };
    const json = JSON.stringify(payload);
    // Reuse the key for an identical retry so a lost response never creates a second partner.
    if (command.current?.json !== json) command.current = { json, key: crypto.randomUUID() };
    setError('');
    try {
      onSaved(partner ? await editPartner(partner.id, { ...payload, version: partner.version }, command.current.key)
        : await createPartner({ ...payload, contact: values.contact }, command.current.key));
    } catch (failure) {
      if (failure instanceof StaffAuthError && [401, 419].includes(failure.status)) { clear(); return; }
      setError(failureMessage(failure, text));
    }
  };
  const field = (name: keyof Values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label htmlFor={`partner-${name}`}>{label}
    <input id={`partner-${name}`} {...props} {...register(name)} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `partner-${name}-error` : undefined} disabled={isSubmitting}/>
    {errors[name] && <span id={`partner-${name}-error`} role="alert">{errors[name]?.message as string}</span>}</label>;
  return <form noValidate className="partner-form" onSubmit={event => void handleSubmit(submit)(event)} aria-label={editing ? text('Edit partner', 'Hariri mshirika') : text('Add partner', 'Ongeza mshirika')}>
    <Panel title={text('Business details', 'Taarifa za biashara')}>
      <div className="partner-grid">
        {field('name', text('Business name', 'Jina la biashara'))}
        {/* The label names only the input: wrapping the combobox would pull its hidden controls into the field's name. */}
        <div className="partner-field"><label htmlFor="partner-category">{text('Business type', 'Aina ya biashara')}</label>
          <Controller control={control} name="category" render={({ field: category }) => <Suspense fallback={<input id="partner-category" className="category-combobox-loading" value={category.value} disabled readOnly aria-busy="true"/>}><CategoryPicker id="partner-category" value={category.value} onChange={category.onChange}
            invalid={!!errors.category} describedBy={errors.category ? 'partner-category-error' : undefined} disabled={isSubmitting} canAdd={canAddCategory}/></Suspense>}/>
          {errors.category && <span id="partner-category-error" role="alert">{errors.category.message}</span>}</div>
        {field('contact', editing ? text('Contact phone · leave blank to keep current', 'Simu · acha wazi kubakiza iliyopo') : text('Contact phone', 'Simu ya mawasiliano'), { placeholder: '+2557XXXXXXXX', inputMode: 'tel' })}
        {field('address', text('Registered address', 'Anwani iliyosajiliwa'))}
        {field('consent_evidence_id', text('Member consent evidence ID · optional', 'ID ya ushahidi wa ridhaa · hiari'))}
      </div>
    </Panel>
    <Panel title={text('Tax and licence', 'Kodi na leseni')} description={text('Mandatory for every partner. Branches can reuse these or carry their own.', 'Ni lazima kwa kila mshirika. Matawi yanaweza kutumia hizi au kuwa na zake.')}>
      <div className="partner-grid">
        {field('tin', text('TIN', 'TIN'), { inputMode: 'numeric', placeholder: '123-456-789' })}
        {field('business_licence_number', text('Business licence number', 'Namba ya leseni ya biashara'))}
        {field('business_licence_expires_on', text('Licence expiry date', 'Tarehe ya kuisha kwa leseni'), { type: 'date' })}
      </div>
    </Panel>
    <Panel title={text('Business locations', 'Maeneo ya biashara')} description={text('One primary location. Turn a switch off when that branch has its own TIN or licence.', 'Eneo moja kuu. Zima swichi tawi likiwa na TIN au leseni yake.')}>
      {errors.locations?.root?.message && <p role="alert">{errors.locations.root.message}</p>}
      <ol className="location-list">
        {locations.fields.map((item, index) => <LocationEditor key={item.id} index={index} control={control} register={register} errors={errors} disabled={isSubmitting} editing={editing && !!item.id}
          onRemove={locations.fields.length > 1 ? () => locations.remove(index) : undefined} text={text}/>)}
      </ol>
      <Button type="button" kind="secondary" disabled={isSubmitting || locations.fields.length >= 50} onClick={() => locations.append(blankLocation())}>{text('Add location', 'Ongeza eneo')}</Button>
    </Panel>
    <Panel title={text('Member-facing copy', 'Maandishi kwa wanachama')} description={text('English and Swahili are reviewed separately by someone other than you.', 'Kiingereza na Kiswahili hukaguliwa kando na mtu mwingine.')}>
      <div className="partner-grid">
        {(['copy_en', 'copy_sw'] as const).map(name => <label key={name} htmlFor={`partner-${name}`}>{name === 'copy_en' ? text('English copy', 'Maandishi ya Kiingereza') : text('Swahili copy', 'Maandishi ya Kiswahili')}
          <textarea id={`partner-${name}`} {...register(name)} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `partner-${name}-error` : undefined} disabled={isSubmitting}/>
          {errors[name] && <span id={`partner-${name}-error`} role="alert">{errors[name]?.message}</span>}</label>)}
      </div>
    </Panel>
    <Panel title={text('Confirm', 'Thibitisha')} description={editing ? text('Saving withdraws any pending or granted approval; the partner must be approved again before it is listed.', 'Kuhifadhi kunaondoa idhini iliyopo; mshirika lazima aidhinishwe tena kabla ya kuorodheshwa.') : text('The partner is saved as a draft. Nothing is published.', 'Mshirika anahifadhiwa kama rasimu. Hakuna kinachochapishwa.')}>
      <label htmlFor="partner-reason">{session?.is_super_admin ? text('Note · optional and audited', 'Maelezo · hiari na yanarekodiwa') : text('Reason · audited', 'Sababu · inakaguliwa')}<textarea id="partner-reason" {...register('reason')} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'partner-reason-error' : undefined} disabled={isSubmitting}/>
        {errors.reason && <span id="partner-reason-error" role="alert">{errors.reason.message}</span>}</label>
      <label className="partner-check"><input type="checkbox" {...register('confirmed')} disabled={isSubmitting}/>{text('I checked these details against the evidence.', 'Nimekagua taarifa hizi dhidi ya ushahidi.')}</label>
      {errors.confirmed && <span role="alert">{errors.confirmed.message}</span>}
      {error && <ActionToast kind="error" message={error}/>}
      <div className="two-buttons"><Button type="button" kind="secondary" disabled={isSubmitting} onClick={onCancel}>{text('Cancel', 'Ghairi')}</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? text('Saving…', 'Inahifadhi…') : editing ? text('Save changes', 'Hifadhi mabadiliko') : text('Save draft', 'Hifadhi rasimu')}</Button></div>
    </Panel>
  </form>;
}

function LocationEditor({ index, control, register, errors, disabled, editing, onRemove, text }: {
  index: number; control: Control<Values>; register: UseFormRegister<Values>; errors: FieldErrors<Values>; disabled: boolean; editing: boolean; onRemove?: (() => void) | undefined; text: Text;
}) {
  const sharesTin = useWatch({ control, name: `locations.${index}.uses_business_tin` });
  const sharesLicence = useWatch({ control, name: `locations.${index}.uses_business_licence` });
  const issues = errors.locations?.[index];
  const id = (name: string) => `location-${index}-${name}`;
  const input = (name: 'label' | 'address' | 'area_code' | 'phone' | 'tin' | 'business_licence_number' | 'business_licence_expires_on', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <label htmlFor={id(name)}>{label}<input id={id(name)} {...props} {...register(`locations.${index}.${name}`)} aria-invalid={!!issues?.[name]} aria-describedby={issues?.[name] ? id(`${name}-error`) : undefined} disabled={disabled}/>
      {issues?.[name] && <span id={id(`${name}-error`)} role="alert">{issues[name]?.message}</span>}</label>;
  return <li className="location-card" aria-label={`${text('Location', 'Eneo')} ${index + 1}`}>
    <div className="partner-grid">
      {input('label', text('Location name', 'Jina la eneo'))}
      {input('address', text('Address', 'Anwani'))}
      {input('area_code', text('Area code · optional', 'Msimbo wa eneo · hiari'))}
      {input('phone', editing ? text('Branch phone · blank keeps current', 'Simu ya tawi · wazi inabakiza iliyopo') : text('Branch phone · optional', 'Simu ya tawi · hiari'), { inputMode: 'tel', placeholder: '+2557XXXXXXXX' })}
    </div>
    <label className="partner-check"><input type="radio" value={index} {...register('primary', { valueAsNumber: true })} disabled={disabled}/>{text('Primary location', 'Eneo kuu')}</label>
    <label className="partner-switch"><input type="checkbox" role="switch" {...register(`locations.${index}.uses_business_tin`)} disabled={disabled}/>{text('Same TIN as business', 'TIN sawa na ya biashara')}</label>
    {!sharesTin && input('tin', text('This location’s TIN', 'TIN ya eneo hili'), { inputMode: 'numeric', placeholder: '123-456-789' })}
    <label className="partner-switch"><input type="checkbox" role="switch" {...register(`locations.${index}.uses_business_licence`)} disabled={disabled}/>{text('Same licence as business', 'Leseni sawa na ya biashara')}</label>
    {!sharesLicence && <div className="partner-grid">
      {input('business_licence_number', text('This location’s licence number', 'Namba ya leseni ya eneo hili'))}
      {input('business_licence_expires_on', text('Licence expiry date', 'Tarehe ya kuisha kwa leseni'), { type: 'date' })}
    </div>}
    {onRemove && <Button type="button" kind="ghost" disabled={disabled} onClick={onRemove}>{text('Remove location', 'Ondoa eneo')}</Button>}
  </li>;
}
