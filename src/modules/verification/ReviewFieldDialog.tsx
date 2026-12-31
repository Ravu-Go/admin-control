import { ActionToast } from '../../design/ActionToast';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../design/components';
import { DialogHeader } from '../../design/DialogHeader';
import { fieldLabel, useVerificationCopy, verificationError } from './verification-copy';
import type { Extraction } from '../../api/verification';

export function ReviewFieldDialog({ field, onCancel, onSave }: { field: Extraction; onCancel:()=>void; onSave:(value:string,reason:string,key:string)=>Promise<void> }) {
  const {text}=useVerificationCopy();
  const id=useId();const dialog=useRef<HTMLDialogElement>(null);const inFlight=useRef(false);const key=useRef<{json:string;id:string}|null>(null);
  const [failure,setFailure]=useState<unknown>(null);
  const isDate=['issued_on','expires_on','licence_expiry'].includes(field.field);
  const schema=z.object({value:z.string().trim().min(1,text('Enter the value shown in the evidence.','Weka taarifa inayoonekana kwenye ushahidi.')).max(255).refine(value=>!isDate||z.iso.date().safeParse(value).success,text('Use YYYY-MM-DD.','Tumia YYYY-MM-DD.')),
    reason:z.string().trim().min(10,text('Explain what you checked (at least 10 characters).','Eleza ulichokagua (angalau herufi 10).')).max(2000),confirmed:z.boolean().refine(Boolean,text('Confirm that you checked the captured document.','Thibitisha kuwa umekagua hati iliyopigwa picha.'))});
  const form=useForm<z.infer<typeof schema>>({resolver:zodResolver(schema),defaultValues:{value:field.extracted_value??'',reason:'',confirmed:false}});
  useEffect(()=>{const element=dialog.current;const previous=document.activeElement;element?.showModal();return()=>{element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};},[]);
  const save=async(values:z.infer<typeof schema>)=>{
    if(inFlight.current)return;inFlight.current=true;setFailure(null);
    const json=JSON.stringify(values);if(key.current?.json!==json)key.current={json,id:crypto.randomUUID()};
    try{await onSave(values.value,values.reason,key.current.id);}catch(error){setFailure(error);}finally{inFlight.current=false;}
  };
  return <dialog ref={dialog} className="confirm-dialog verification-field-dialog" aria-labelledby={`${id}-title`} onCancel={event=>{event.preventDefault();if(!inFlight.current)onCancel();}}>
    <DialogHeader title={`${text('Check field','Kagua taarifa')} · ${fieldLabel(field.field,text)}`} id={`${id}-title`} closeLabel={text('Close','Funga')} onClose={()=>{if(!inFlight.current)onCancel();}}/>
    <p>{text('Read the captured document. Confidence is a hint, not proof.','Soma hati iliyopigwa picha. Kiwango cha uhakika ni kidokezo, si uthibitisho.')}</p>
    <form noValidate onSubmit={event=>void form.handleSubmit(save)(event)}>
      <label htmlFor={`${id}-value`}>{fieldLabel(field.field,text)}{isDate?' · YYYY-MM-DD':''}</label>
      <input id={`${id}-value`} autoFocus maxLength={255} {...form.register('value')} aria-invalid={!!form.formState.errors.value} aria-describedby={form.formState.errors.value?`${id}-value-error`:undefined} disabled={form.formState.isSubmitting}/>
      {form.formState.errors.value&&<p id={`${id}-value-error`} role="alert">{form.formState.errors.value.message}</p>}
      <label htmlFor={`${id}-reason`}>{text('What did you check?','Umekagua nini?')}</label><textarea className="resize-none" id={`${id}-reason`} {...form.register('reason')} aria-invalid={!!form.formState.errors.reason} aria-describedby={form.formState.errors.reason?`${id}-reason-error`:undefined} disabled={form.formState.isSubmitting}/>
      {form.formState.errors.reason&&<p id={`${id}-reason-error`} role="alert">{form.formState.errors.reason.message}</p>}
      <label className="checkbox"><input type="checkbox" {...form.register('confirmed')} disabled={form.formState.isSubmitting}/>{text('I checked this value against the captured document.','Nimekagua taarifa hii dhidi ya hati iliyopigwa picha.')}</label>
      {form.formState.errors.confirmed&&<p role="alert">{form.formState.errors.confirmed.message}</p>}
      {failure!==null&&<ActionToast kind="error" message={verificationError(failure,text)}/>}
      <div className="dialog-actions"><Button kind="secondary" disabled={form.formState.isSubmitting} onClick={onCancel}>{text('Cancel','Ghairi')}</Button><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting?text('Saving…','Inahifadhi…'):text('Confirm field','Thibitisha taarifa')}</Button></div>
    </form>
  </dialog>;
}
