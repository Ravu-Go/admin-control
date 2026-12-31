import { ActionToast } from '../../design/ActionToast';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { commandSos, loadSosResponders, sosKeys, type SosDetail, type SosCommand } from '../../api/sos';
import { Button, ConfirmDialog, Panel, Hint } from '../../design/components';
import { useSosCopy, sosError, eventCopy } from './sos-copy';
import { Select } from '../../design/Select';

export type CommandMode='assignment'|'contacting'|'escalated'|'notes'|'closure';
export function SosCommandForm({mode,incident,canConfirm,onCancel,onDone}:{mode:CommandMode;incident:SosDetail;canConfirm:boolean;onCancel:()=>void;onDone:()=>void}){
  const {text,locale}=useSosCopy();const id=useId();const alive=useRef(false);const [version]=useState(incident.version);const [review,setReview]=useState(false);const [failure,setFailure]=useState<unknown>(null);const [page,setPage]=useState(1);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const roster=useQuery({queryKey:[...sosKeys.all,'roster',incident.id,page],queryFn:({signal})=>loadSosResponders(incident.id,page,signal),enabled:mode==='assignment'||mode==='closure',retry:false});
  const title=mode==='closure'?text('Resolve incident · confirm','Tatua tukio · thibitisha'):mode==='assignment'?text('Assign responsible responder','Kabidhi mhudumu anayewajibika'):mode==='contacting'?text('Record contact attempt','Rekodi jaribio la mawasiliano'):mode==='escalated'?text('Escalate incident','Peleka tukio ngazi ya juu'):text('Record response evidence','Rekodi ushahidi wa mwitikio');
  const schema=z.object({responder_id:z.string(),note:z.string().trim().max(2000),outcome:z.string().trim().max(2000),evidence_id:z.string(),follow_up_owner_id:z.string(),en:z.string().trim().max(2000),sw:z.string().trim().max(2000),reviewed_en:z.boolean(),reviewed_sw:z.boolean(),location_no_longer_needed:z.boolean()}).superRefine((value,context)=>{
    const missing=(path:keyof typeof value,message:string)=>context.addIssue({code:'custom',path:[path],message});
    if(mode==='assignment'&&!value.responder_id)missing('responder_id',text('Choose an eligible responder.','Chagua mhudumu mwenye ruhusa.'));
    if(['contacting','escalated','notes'].includes(mode)&&value.note.trim().length<10)missing('note',text('Record at least 10 characters describing the action and outcome.','Rekodi angalau herufi 10 zinazoeleza hatua na matokeo.'));
    if(mode==='closure'){
      for(const key of ['outcome','en','sw'] as const)if(value[key].trim().length<10)missing(key,text('Enter and review the complete text (at least 10 characters).','Andika na uhakiki ujumbe kamili (angalau herufi 10).'));
      for(const key of ['evidence_id','follow_up_owner_id'] as const)if(!value[key])missing(key,text('Select a current retained record.','Chagua rekodi ya sasa iliyohifadhiwa.'));
      for(const key of ['reviewed_en','reviewed_sw','location_no_longer_needed'] as const)if(!value[key])missing(key,text('Explicit confirmation is required.','Uthibitisho wa wazi unahitajika.'));
    }
  });
  type Values=z.infer<typeof schema>;
  const form=useForm<Values>({resolver:zodResolver(schema),defaultValues:{responder_id:'',note:'',outcome:'',evidence_id:'',follow_up_owner_id:'',
    en:'A responder recorded an outcome for your incident. Contact support if further help is needed.',sw:'Mhudumu amerekodi matokeo ya tukio lako. Wasiliana na usaidizi ikiwa unahitaji msaada zaidi.',reviewed_en:false,reviewed_sw:false,location_no_longer_needed:false}});
  const [draft,setDraft]=useState<Values|null>(null);
  const stale=version!==incident.version;
  const ready=canConfirm&&!stale&&(!['assignment','closure'].includes(mode)||(!!roster.data&&!roster.isError&&!roster.isFetching));
  const error=(field:keyof Values)=>form.formState.errors[field]?.message?<p role="alert" id={`${id}-${field}-error`}>{form.formState.errors[field]?.message}</p>:null;
  const described=(field:keyof Values)=>({ 'aria-invalid':!!form.formState.errors[field], 'aria-describedby':form.formState.errors[field]?`${id}-${field}-error`:undefined });
  const responders=(name:'responder_id'|'follow_up_owner_id')=><><label htmlFor={`${id}-${name}`}>{name==='responder_id'?text('Eligible responder','Mhudumu mwenye ruhusa'):text('Follow-up owner · required','Msimamizi wa ufuatiliaji · lazima')}</label><Select id={`${id}-${name}`} {...form.register(name)} {...described(name)} disabled={!canConfirm||roster.isPending||roster.isError}><option value="">{text('Choose a responder','Chagua mhudumu')}</option>{roster.data?.data.map(person=><option key={person.id} value={person.id}>{text('Responder','Mhudumu')} #{person.id}</option>)}</Select>{error(name)}{roster.isError&&<p role="alert">{text('Responder roster could not be verified.','Orodha ya wahudumu haikuweza kuthibitishwa.')} <Button kind="ghost" onClick={()=>void roster.refetch()}>{text('Retry','Jaribu tena')}</Button></p>}{(roster.data?.meta.last_page??1)>1&&<div className="sos-roster-pager"><Button kind="secondary" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>{text('Previous responders','Wahudumu waliotangulia')}</Button><span>{page}/{roster.data?.meta.last_page}</span><Button kind="secondary" disabled={page>=(roster.data?.meta.last_page??1)} onClick={()=>setPage(value=>value+1)}>{text('More responders','Wahudumu zaidi')}</Button></div>}<Hint>{text('Eligibility does not confirm that someone is available or on duty.','Kuwa na ruhusa hakuthibitishi kuwa mhudumu yuko tayari au zamu.')}</Hint></>;
  return <Panel title={title} className="sos-command-panel">
    {stale&&<p role="alert">{text('This incident changed. Keep your notes and return to review the current version before submitting.','Tukio limebadilika. Hifadhi maelezo yako na urudi kukagua toleo la sasa kabla ya kutuma.')}</p>}
    {!canConfirm&&<p role="status">{text('This action is unavailable for the current assignment or status.','Hatua hii haipatikani kwa jukumu au hali ya sasa.')}</p>}
    <form noValidate onSubmit={event=>void form.handleSubmit(values=>{setDraft(values);setReview(true);})(event)}>
      {mode==='assignment'&&responders('responder_id')}
      {['contacting','escalated','notes'].includes(mode)&&<><label htmlFor={`${id}-note`}>{text('Action, contact method and outcome · required','Hatua, njia ya mawasiliano na matokeo · lazima')}</label><textarea id={`${id}-note`} className="resize-none" {...form.register('note')} {...described('note')}/>{error('note')}</>}
      {mode==='closure'&&<>
        <label htmlFor={`${id}-outcome`}>{text('Outcome · required','Matokeo · lazima')}</label><textarea id={`${id}-outcome`} className="resize-none" {...form.register('outcome')} {...described('outcome')}/>{error('outcome')}
        <label htmlFor={`${id}-evidence_id`}>{text('Retained response evidence · required','Ushahidi wa mwitikio uliohifadhiwa · lazima')}</label><Select id={`${id}-evidence_id`} {...form.register('evidence_id')} {...described('evidence_id')}><option value="" disabled>{text('Choose a recorded response event','Chagua hatua iliyorekodiwa')}</option>{incident.events.filter(event=>['contacting','responding','escalated','note_added','note'].includes(event.event)).map(event=><option key={event.id} value={event.id}>{eventCopy(event.event,text)} #{event.id} · {new Intl.DateTimeFormat(locale,{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit'}).format(new Date(event.created_at))}</option>)}</Select>{error('evidence_id')}
        {responders('follow_up_owner_id')}
        {(['en','sw'] as const).map(language=><div key={language}><label htmlFor={`${id}-${language}`}>{text('Exact status update to the person','Taarifa kamili ya hali kwa mhusika')} · {language.toUpperCase()}</label><textarea id={`${id}-${language}`} className="resize-none" lang={language} {...form.register(language,{onChange:()=>form.setValue(language==='en'?'reviewed_en':'reviewed_sw',false)})} {...described(language)}/>{error(language)}<label className="checkbox"><input type="checkbox" {...form.register(language==='en'?'reviewed_en':'reviewed_sw')}/>{text('I reviewed this exact message','Nimehakiki ujumbe huu kamili')} · {language.toUpperCase()}</label>{error(language==='en'?'reviewed_en':'reviewed_sw')}</div>)}
        <label className="checkbox"><input type="checkbox" {...form.register('location_no_longer_needed')}/>{text('I confirm that location is no longer needed for the response.','Nathibitisha kuwa eneo halihitajiki tena kwa mwitikio.')}</label>{error('location_no_longer_needed')}
        <Hint>{text('The exact update is recorded in the app. The timeline remains intact. Do not claim emergency rescue.','Taarifa hii kamili huhifadhiwa kwenye programu. Historia hubaki. Usidai uokoaji wa dharura.')}</Hint>
      </>}
      {failure!==null&&<ActionToast kind="error" message={sosError(failure,text)}/>}
      <div className="sos-command-actions"><Button kind="secondary" onClick={onCancel}>{text('Keep incident open','Acha tukio wazi')}</Button><Button type="submit" disabled={!ready}>{mode==='closure'?text('Review safe resolution…','Kagua ufungaji salama…'):text('Review action…','Kagua hatua…')}</Button></div>
    </form>
    {review&&draft&&<ConfirmDialog confirmKind={mode==='closure'?'danger':'primary'} title={title} version={version} currentVersion={incident.version} canConfirm={ready} onCancel={()=>setReview(false)} onConfirm={async command=>{
      const base={version:command.version,confirmed:true as const,reason:command.reason};let payload:SosCommand;
      if(mode==='assignment')payload={...base,responder_id:draft.responder_id};else if(mode==='closure')payload={...base,outcome:draft.outcome,evidence_ids:[draft.evidence_id],follow_up_owner_id:draft.follow_up_owner_id,location_no_longer_needed:true,member_message:{en:draft.en,sw:draft.sw}};
      else if(mode==='notes')payload={...base,note:draft.note};else payload={...base,status:mode,note:draft.note};
      try{await commandSos(incident.id,mode==='contacting'||mode==='escalated'?'transitions':mode,payload,command.idempotencyKey);if(alive.current)onDone();}catch(error){if(alive.current)setFailure(error);throw error;}
    }}/>}
  </Panel>;
}
