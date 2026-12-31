import { ActionToast } from '../../design/ActionToast';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, BilingualPreview, Panel, StatusBadge, Hint } from '../../design/components';
import { Icon } from '../../design/Icon';
import { PageHeader } from '../../design/PageHeader';
import { decideDocument, previewRejection, type DecisionResult, type RejectionPreview, type ReviewDocument } from '../../api/verification';
import { documentLabel, rejectionLabel, rejectionReasons, suggestedCopy, useVerificationCopy, verificationError } from './verification-copy';

export function RejectionPanel({ document, disclosureId, active, onBack, onDecided }: { document:ReviewDocument; disclosureId:string; active:boolean; onBack:()=>void; onDecided:(result:DecisionResult)=>void }) {
  const {text}=useVerificationCopy();
  const [preview,setPreview]=useState<RejectionPreview|null>(null);
  const [failure,setFailure]=useState<unknown>(null);
  const [busy,setBusy]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const [previewExpired,setPreviewExpired]=useState(false);
  useEffect(()=>{
    if(!preview)return;
    const timer=window.setTimeout(()=>setPreviewExpired(true),Math.max(0,Date.parse(preview.expires_at)-Date.now()));
    return()=>window.clearTimeout(timer);
  },[preview]);
  const alive=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const guard=useRef(false);const previewKey=useRef<{json:string;id:string}|null>(null);const decisionKey=useRef<string|null>(null);
  const schema=z.object({reason_code:z.enum(rejectionReasons), reason:z.string().trim().min(10,text('Add a specific reason of at least 10 characters.','Ongeza sababu maalum ya angalau herufi 10.')).max(2000),
    en:z.string().trim().min(10,text('Review the complete English message.','Kagua ujumbe kamili wa Kiingereza.')).max(2000),sw:z.string().trim().min(10,text('Review the complete Swahili message.','Kagua ujumbe kamili wa Kiswahili.')).max(2000),
    reviewed_en:z.boolean().refine(Boolean,text('Confirm the English copy.','Thibitisha ujumbe wa Kiingereza.')),reviewed_sw:z.boolean().refine(Boolean,text('Confirm the Swahili copy.','Thibitisha ujumbe wa Kiswahili.'))});
  type Values=z.infer<typeof schema>;
  const form=useForm<Values>({resolver:zodResolver(schema),defaultValues:{reason:'',en:'',sw:'',reviewed_en:false,reviewed_sw:false}});
  const current=useWatch({control:form.control});
  const selected=current.reason_code;
  const createPreview=async(values:Values)=>{
    if(!active||guard.current)return;guard.current=true;setBusy(true);setFailure(null);
    const payload={version:document.version,confirmed:true as const,reason:values.reason,reason_code:values.reason_code,member_message:{en:values.en,sw:values.sw},disclosure_id:disclosureId};
    const json=JSON.stringify(payload);if(previewKey.current?.json!==json)previewKey.current={json,id:crypto.randomUUID()};
    try{const result=await previewRejection(document.id,payload,previewKey.current.id);if(!alive.current)return;setPreview(result);setPreviewExpired(false);setConfirmed(false);decisionKey.current=crypto.randomUUID();}catch(error){if(alive.current)setFailure(error);}finally{guard.current=false;if(alive.current)setBusy(false);}
  };
  const reject=async()=>{
    if(!active||!preview||!confirmed||guard.current||Date.parse(preview.expires_at)<=Date.now())return;
    guard.current=true;setBusy(true);setFailure(null);
    try{const result=await decideDocument(document.id,{version:document.version,confirmed:true,reason:current.reason??'',decision:'reject',preview_id:preview.preview_id,copy_hash:preview.copy_hash,confirmed_extraction_ids:[],disclosure_id:disclosureId},decisionKey.current??crypto.randomUUID());if(alive.current)onDecided(result);}catch(error){if(alive.current)setFailure(error);}finally{guard.current=false;if(alive.current)setBusy(false);}
  };
  return <div className="verification-screen" onKeyDown={event=>{
    if(event.key==='Escape'&&!busy){event.preventDefault();onBack();}
    if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&preview&&confirmed){event.preventDefault();void reject();}
  }}>
    <PageHeader title={text('Document decision · reject preview','Uamuzi wa hati · hakiki kukataa')} subtitle={`${documentLabel(document.kind,text)} · #${document.id} · ${text('Confirm the reason and exact message before submitting','Thibitisha sababu na ujumbe kamili kabla ya kutuma')}`}
      action={<Button kind="secondary" disabled={busy} onClick={onBack}>{text('Back to review','Rudi kukagua')}</Button>}/>
    <StatusBadge status="pending" label={text('Draft decision','Rasimu ya uamuzi')}/>
    {!active&&<p role="alert">{text('The private view expired or access changed. Return to review and open current evidence again.','Mwonekano wa faragha umeisha muda au ruhusa imebadilika. Rudi kukagua ushahidi wa sasa.')}</p>}
    <div className="verification-rejection-grid">
      <Panel title={text('Rejection reason · required','Sababu ya kukataa · lazima')} description={text('A suggestion is not a submitted decision','Pendekezo si uamuzi uliowasilishwa')}>
        <fieldset className="verification-reasons" disabled={busy||!!preview}><legend className="sr-only">{text('Choose a rejection reason','Chagua sababu ya kukataa')}</legend>
          {rejectionReasons.map(reason=><label className={`verification-reason-option${selected===reason?' selected':''}`} key={reason}>
            <input type="radio" value={reason} {...form.register('reason_code')} onChange={()=>{
              form.setValue('reason_code',reason,{shouldValidate:true});const copy=suggestedCopy(reason);
              form.setValue('en',copy.en);form.setValue('sw',copy.sw);form.setValue('reviewed_en',false);form.setValue('reviewed_sw',false);setConfirmed(false);
            }}/><Icon name={selected===reason?'check':'doc'} size={18}/>{rejectionLabel(reason,text)}
          </label>)}
        </fieldset>
        {form.formState.errors.reason_code&&<p role="alert">{text('Choose the reason that applies to this document.','Chagua sababu inayohusu hati hii.')}</p>}
        <label className="verification-input-label" htmlFor="rejection-reason">{text('Internal decision reason','Sababu ya ndani ya uamuzi')}<textarea className="resize-none" id="rejection-reason" {...form.register('reason')} disabled={busy||!!preview} aria-invalid={!!form.formState.errors.reason} aria-describedby={form.formState.errors.reason?'rejection-reason-error':undefined}/></label>
        {form.formState.errors.reason&&<p role="alert" id="rejection-reason-error">{form.formState.errors.reason.message}</p>}
        <Hint>{text('Reject opens this preview. Only Confirm rejection records a decision.','Kukataa hufungua hakiki hii. Thibitisha kukataa pekee ndiko kunakohifadhi uamuzi.')}</Hint>
      </Panel>
      <div className="verification-rejection-message">
        <Panel title={text('Exact message to driver','Ujumbe kamili kwa dereva')} description={text('The same reviewed copy is saved in the app and used for WhatsApp when configured and consented','Ujumbe uleule uliohakikiwa huhifadhiwa kwenye programu na kutumika WhatsApp inapokuwa imesanidiwa na kuidhinishwa')}>
          {preview?<BilingualPreview copy={preview.member_message} reviews={{en:true,sw:true}}/>:<form noValidate id="rejection-copy" onSubmit={event=>void form.handleSubmit(createPreview)(event)}>
            {(['en','sw'] as const).map(locale=><div className="verification-message-field" key={locale}>
              <label htmlFor={`member-copy-${locale}`}>{text('Member message','Ujumbe kwa mwanachama')} · {locale.toUpperCase()}</label><textarea className="resize-none" id={`member-copy-${locale}`} lang={locale} {...form.register(locale,{onChange:()=>form.setValue(locale==='en'?'reviewed_en':'reviewed_sw',false)})} disabled={busy} aria-invalid={!!form.formState.errors[locale]} aria-describedby={form.formState.errors[locale]?`copy-error-${locale}`:undefined}/>
              {form.formState.errors[locale]&&<p id={`copy-error-${locale}`} role="alert">{form.formState.errors[locale]?.message}</p>}
              <label className="checkbox"><input type="checkbox" {...form.register(locale==='en'?'reviewed_en':'reviewed_sw')} disabled={busy}/>{text('I reviewed this exact message','Nimehakiki ujumbe huu kamili')} · {locale.toUpperCase()}</label>
              {form.formState.errors[locale==='en'?'reviewed_en':'reviewed_sw']&&<p role="alert">{form.formState.errors[locale==='en'?'reviewed_en':'reviewed_sw']?.message}</p>}
            </div>)}
          </form>}
          <Hint>{text('Message version, reviewer and evidence references are retained. Queued is not delivered.','Toleo la ujumbe, mhakiki na rejea za ushahidi zinahifadhiwa. Kuwa kwenye foleni si uthibitisho wa kufika.')}</Hint>
        </Panel>
        <Panel className="verification-notice" title={text('Reject only this document','Kataa hati hii pekee')}><Icon name="shield" size={24}/><p>{text('Other approved documents remain approved. Account and membership status stay separate.','Hati nyingine zilizoidhinishwa hubaki hivyo. Hali ya akaunti na uanachama ni tofauti.')}</p></Panel>
        {preview&&<><label className="checkbox verification-final-check"><input type="checkbox" checked={confirmed} disabled={busy||!active} onChange={event=>setConfirmed(event.target.checked)}/>{text('I confirm rejection of only this document using the exact preview above.','Nathibitisha kukataa hati hii pekee kwa kutumia ujumbe kamili uliohakikiwa hapo juu.')}</label><p className="verification-caption">{text('Preview expires at','Hakiki inaisha saa')} {new Intl.DateTimeFormat('en-TZ',{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit'}).format(new Date(preview.expires_at))} EAT</p></>}
        {previewExpired&&<p role="alert">{text('This preview expired. Edit the draft and prepare a current preview.','Hakiki hii imeisha muda. Hariri rasimu na uandae hakiki mpya.')}</p>}
        {failure!==null&&<ActionToast kind="error" message={verificationError(failure,text)}/>}
        <div className="verification-decision-actions"><Button kind="secondary" disabled={busy} onClick={onBack}>{text('Cancel · Esc','Ghairi · Esc')}</Button>
          {preview?<><Button kind="secondary" disabled={busy} onClick={()=>{setPreview(null);setConfirmed(false);}}>{text('Edit draft','Hariri rasimu')}</Button><Button kind="danger" disabled={busy||!active||!confirmed||previewExpired} onClick={()=>void reject()}>{busy?text('Recording…','Inarekodi…'):text('Confirm rejection · Ctrl+Enter','Thibitisha kukataa · Ctrl+Enter')}</Button></>
            :<Button type="submit" form="rejection-copy" disabled={busy||!active}>{busy?text('Preparing preview…','Inaandaa hakiki…'):text('Preview exact message','Hakiki ujumbe kamili')}</Button>}
        </div>
      </div>
    </div>
  </div>;
}
