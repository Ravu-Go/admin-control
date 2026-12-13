import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { claimCase, decideDocument, discloseDocument, editExtraction, loadCase, readEvidence, type DecisionResult, type Disclosure, type Extraction, type ReviewDocument, type VerificationCase } from '../../api/verification';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, ConfirmDialog, KeyboardHints, Panel, StatusBadge, Timeline, type ConfirmedCommand, Hint } from '../../design/components';
import { Icon } from '../../design/Icon';
import { LoadingState } from '../../design/States';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { VerificationFailure } from './VerificationQueue';
import { documentLabel, fieldLabel, reasonLabel, useVerificationCopy, verificationError } from './verification-copy';
import { ReviewFieldDialog } from './ReviewFieldDialog';
import { RejectionPanel } from './RejectionPanel';
import './Verification.css';

const PdfEvidence=lazy(()=>import('./PdfEvidence'));
type PrivateView = Disclosure & {url:string;mime:string;blob:Blob;viewed:boolean};
export function VerificationReview() {
  const {caseId=''}=useParams();const [params,setParams]=useSearchParams();const location=useLocation();
  const {text}=useVerificationCopy();const {clear}=useStaffSession();
  const result=useQuery({queryKey:['verification-case',caseId],queryFn:({signal})=>loadCase(caseId,signal),retry:false});
  useEffect(()=>{if(result.error instanceof StaffAuthError&&[401,419].includes(result.error.status))clear();},[result.error,clear]);
  if(result.isPending)return <LoadingState previousTimestamp={null}/>;
  if(result.isError)return <VerificationFailure error={result.error} retry={()=>void result.refetch()}/>;
  const selected=params.get('document');const document=selected?result.data.documents.find(doc=>doc.id===selected):result.data.documents.find(doc=>['under_review','pending'].includes(doc.status))??result.data.documents[0];
  if(!document)return <Panel title={text('Document not available in this case','Hati haipatikani kwenye kesi hii')}><Link to="/verification">{text('Back to queue','Rudi kwenye foleni')}</Link></Panel>;
  return <ReviewWorkspace key={`${caseId}:${document.id}`} caseRecord={result.data} document={document} rejecting={params.get('mode')==='reject'}
    setMode={mode=>setParams(current=>{const next=new URLSearchParams(current);if(mode)next.set('mode',mode);else next.delete('mode');return next;},{state:location.state})}
    selectDocument={id=>setParams(current=>{const next=new URLSearchParams(current);next.set('document',id);next.delete('mode');return next;},{state:location.state})}/>;
}

function ReviewWorkspace({caseRecord,document:doc,rejecting,setMode,selectDocument}:{caseRecord:VerificationCase;document:ReviewDocument;rejecting:boolean;setMode:(mode:string)=>void;selectDocument:(id:string)=>void}) {
  const {text,locale}=useVerificationCopy();const {session,clear}=useStaffSession();const navigate=useNavigate();const client=useQueryClient();const location=useLocation();
  const candidate=(location.state as {returnTo?:unknown}|null)?.returnTo;
  const returnTo=typeof candidate==='string'&&/^\/verification(?:\?[^#]*)?$/.test(candidate)?candidate:'/verification';
  const [privateView,setPrivateView]=useState<PrivateView|null>(null);
  const [claiming,setClaiming]=useState(false);const [viewPurpose,setViewPurpose]=useState(false);const [approve,setApprove]=useState(false);
  const [privacyCommand,setPrivacyCommand]=useState<ConfirmedCommand|null>(null);
  const [field,setField]=useState<Extraction|null>(null);const [zoom,setZoom]=useState(1);const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState<unknown>(null);const [privacyExpired,setPrivacyExpired]=useState(false);
  const pending=useRef<AbortController|null>(null);const generation=useRef(0);const alive=useRef(false);const url=useRef<string|null>(null);
  const canDisclose=!!session?.permissions.includes('pii.disclose');
  const canClaim=!!session?.permissions.includes('verification.review')&&!caseRecord.closed_at&&(!caseRecord.assigned_to||caseRecord.assigned_to===session.staff_id||session.is_super_admin===true);
  const owned=caseRecord.assigned_to===session?.staff_id;
  // A Super Administrator decides any open case; deciding takes it over and is audited.
  const canReview=(owned||session?.is_super_admin===true)&&!caseRecord.closed_at&&!!session?.permissions.includes('verification.review')&&['under_review','pending'].includes(doc.status);
  // The expiry timer effect clears privateView, so render needs no clock read.
  const visiblePrivate=canDisclose&&privateView?.document_id===doc.id&&doc.version<=privateView.document_version?privateView:null;
  const ready=!!visiblePrivate?.viewed&&!busy;
  const checked=doc.extractions.filter(row=>row.flagged).every(row=>row.confirmed_by===session?.staff_id);
  const canApprove=canReview&&ready&&checked&&(doc.kind!=='licence'||doc.driver_details_confirmed);
  const clearPrivate=useCallback(()=>{pending.current?.abort();pending.current=null;generation.current++;if(url.current){URL.revokeObjectURL(url.current);url.current=null;}setPrivateView(null);setField(null);setApprove(false);setBusy(false);},[]);
  const evidenceReady=useCallback((id:string)=>setPrivateView(previous=>previous?.id===id?{...previous,viewed:true}:previous),[]);
  const evidenceError=useCallback(()=>{clearPrivate();setFailure(new StaffAuthError(0,'unavailable'));},[clearPrivate]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;pending.current?.abort();if(url.current)URL.revokeObjectURL(url.current);};},[]);
  useEffect(()=>{
    if(!privateView)return;
    const timer=window.setTimeout(()=>{setPrivacyExpired(true);clearPrivate();},Math.max(0,Date.parse(privateView.expires_at)-Date.now()));
    return()=>window.clearTimeout(timer);
  },[privateView,clearPrivate]);
  useEffect(()=>{
    if(!canDisclose||(privateView&&doc.version>privateView.document_version)){
      const timer=window.setTimeout(clearPrivate,0);return()=>window.clearTimeout(timer);
    }
  },[canDisclose,doc.version,privateView,clearPrivate]);
  const fail=(error:unknown)=>{if(error instanceof StaffAuthError&&[401,419].includes(error.status)){clear();return;}setFailure(error);};
  const openPrivate=async(command:ConfirmedCommand)=>{
    setPrivacyCommand(null);setFailure(null);setBusy(true);setPrivacyExpired(false);
    const controller=new AbortController();pending.current=controller;const context=++generation.current;
    try{
      const grant=await discloseDocument(doc.id,{version:command.version,confirmed:true,reason:command.reason,purpose:command.reason},command.idempotencyKey,controller.signal);
      const blob=await readEvidence(doc.id,{version:grant.document_version,disclosure_id:grant.id,confirmed:true,reason:'Read evidence for the explicitly confirmed private review.'},controller.signal);
      if(!alive.current||context!==generation.current)return;
      const objectURL=URL.createObjectURL(blob);url.current=objectURL;setPrivateView({...grant,url:objectURL,mime:blob.type,blob,viewed:false});setZoom(1);
    }catch(error){if(alive.current&&context===generation.current)fail(error);}finally{if(alive.current&&context===generation.current){setBusy(false);pending.current=null;}}
  };
  const onDecided=(result:DecisionResult)=>{clearPrivate();navigate(returnTo,{state:{decision:result.document.status==='verified'?'approve':'reject',delivery:result.delivery}});};
  const saveField=async(value:string,reason:string,key:string)=>{
    if(!field||!visiblePrivate||!canReview)throw new StaffAuthError(403,'request_failed');
    const result=await editExtraction(doc.id,field.id,{version:field.version,document_version:visiblePrivate.document_version,confirmed:true,field_confirmed:true,reason,value,disclosure_id:visiblePrivate.id},key);
    if(!alive.current)return;
    setPrivateView(previous=>previous?{...previous,document_version:result.document_version,extractions:previous.extractions.map(row=>row.id===field.id?{...result.extraction,extracted_value:value,profile_value:row.profile_value}:row)}:null);
    client.setQueryData<VerificationCase>(['verification-case',caseRecord.id],previous=>previous?{...previous,version:result.case_version,documents:previous.documents.map(document=>document.id===doc.id?{...document,version:result.document_version,extractions:document.extractions.map(row=>row.id===field.id?result.extraction:row)}:document)}:previous);
    setField(null);setFailure(null);
  };
  if(rejecting)return <RejectionPanel document={{...doc,version:visiblePrivate?.document_version??doc.version}} disclosureId={visiblePrivate?.id??''} active={canReview&&ready}
    onBack={()=>setMode('')} onDecided={onDecided}/>;
  return <div className="verification-screen" onKeyDown={event=>{
    if((event.target as HTMLElement).closest('input,textarea,select,dialog'))return;
    if(event.key.toLowerCase()==='a'&&canApprove){event.preventDefault();setApprove(true);}
    if(event.key.toLowerCase()==='r'&&canReview&&ready){event.preventDefault();setMode('reject');}
    if(['+','='].includes(event.key)&&ready){event.preventDefault();setZoom(value=>Math.min(3,value+.25));}
    if(event.key==='-'&&ready){event.preventDefault();setZoom(value=>Math.max(.75,value-.25));}
    const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-field-check]'));
    if(['j','k'].includes(event.key.toLowerCase())&&buttons.length){event.preventDefault();const current=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[(current+(event.key.toLowerCase()==='j'?1:buttons.length-1)+buttons.length)%buttons.length]?.focus();}
    if(event.key.toLowerCase()==='e'&&canReview&&ready){const current=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-field-check]');if(current){event.preventDefault();current.click();}}
  }}>
    <PageHeader above={<Breadcrumbs items={[{ label: text('Verification', 'Uhakiki'), to: returnTo }, { label: `${text('Case','Kesi')} #${caseRecord.account_id}` }]}/>} title={`${text('Review','Kagua')} ${documentLabel(doc.kind,text).toLocaleLowerCase(locale)}`} subtitle={`#${caseRecord.account_id} · ${caseRecord.exception_reasons.map(reason=>reasonLabel(reason,text)).join(' · ')} · ${owned?text('Assigned to you','Umekabidhiwa'):caseRecord.assigned_to?`${text('Reviewer','Mhakiki')} #${caseRecord.assigned_to}`:text('Unassigned','Haijakabidhiwa')}`}
      action={canClaim&&!owned?<Button onClick={()=>setClaiming(true)}>{caseRecord.assigned_to?text('Reassign to me…','Nikabidhi mimi…'):text('Take ownership…','Chukua kesi…')}</Button>:undefined}/>
    <div className="verification-review-bar"><Link className="button secondary" to={returnTo}>{text('Back to queue','Rudi kwenye foleni')}</Link><StatusBadge status={doc.status==='verified'?'success':doc.status==='rejected'?'danger':'pending'} label={doc.status==='verified'?text('Verified','Imethibitishwa'):doc.status==='rejected'?text('Rejected','Imekataliwa'):text('Under review','Inakaguliwa')}/><KeyboardHints hints={[{keys:'A',action:text('Approve…','Idhinisha…')},{keys:'R',action:text('Reject…','Kataa…')},{keys:'E',action:text('Edit field','Hariri taarifa')},{keys:'J/K',action:text('Next field','Taarifa inayofuata')},{keys:'+/−',action:text('Zoom','Kuza')}]}/></div>
    {caseRecord.documents.length>1&&<SegmentedFilter label={text('Account documents','Nyaraka za akaunti')} value={doc.id} onChange={selectDocument} options={caseRecord.documents.map(document=>({id:document.id,label:documentLabel(document.kind,text)}))}/>}
    {!caseRecord.automation_available&&<p className="verification-system-note"><Icon name="clock" size={18}/>{text('Automatic checks are unavailable. Review the submitted information against the captured document.','Ukaguzi wa kiotomatiki haupatikani. Kagua taarifa zilizowasilishwa dhidi ya hati iliyopigwa picha.')}</p>}
    {!canReview&&<p className="verification-system-note">{caseRecord.closed_at?text('This case is closed. Its evidence and decision history are retained.','Kesi hii imefungwa. Ushahidi na historia ya maamuzi vimehifadhiwa.'):owned?text('This document is read-only.','Hati hii ni ya kusoma tu.'):text('Take ownership to record a decision. Another reviewer’s case is read-only unless a super administrator explicitly reassigns it.','Chukua kesi ili kurekodi uamuzi. Kesi ya mhakiki mwingine ni ya kusoma tu, isipokuwa msimamizi mkuu aikabidhi upya waziwazi.')}</p>}
    {privacyExpired&&<p role="status">{text('Private view expired and was cleared. Open current evidence again to continue.','Mwonekano wa faragha umeisha muda na umefutwa. Fungua ushahidi wa sasa ili kuendelea.')}</p>}
    {failure!==null&&<div role="alert"><p>{verificationError(failure,text)}</p><Button kind="secondary" disabled={busy} onClick={()=>{clearPrivate();void client.invalidateQueries({queryKey:['verification-case',caseRecord.id]});setFailure(null);}}>{text('Reload current record','Pakia rekodi ya sasa')}</Button></div>}
    <div className="verification-review-grid">
      <Panel title={text('Captured document','Hati iliyopigwa picha')} description={text('Sensitive evidence is masked until a purpose and password check are recorded','Ushahidi nyeti umefichwa hadi kusudi na nenosiri vithibitishwe')} className="verification-evidence-panel">
        {visiblePrivate?<><div className="verification-private-heading"><span><Icon name="shield" size={18}/>{text('Private view','Mwonekano wa faragha')}</span><Button kind="ghost" disabled={busy} onClick={clearPrivate}>{text('Hide','Ficha')}</Button></div>
          <div className="verification-evidence-scroll" aria-label={text('Captured evidence viewer','Mwonekano wa ushahidi')}>
            {visiblePrivate.mime==='application/pdf'?<div style={{width:`${zoom*100}%`}}><Suspense fallback={<p role="status">{text('Rendering private document…','Inaonyesha hati ya faragha…')}</p>}><PdfEvidence blob={visiblePrivate.blob} id={visiblePrivate.id} label={text('Private captured PDF page','Ukurasa wa PDF ya faragha')} loadingLabel={text('Rendering private document…','Inaonyesha hati ya faragha…')} onReady={evidenceReady} onError={evidenceError}/></Suspense></div>
              :<div style={{width:`${zoom*100}%`}}><img src={visiblePrivate.url} alt={text('Private captured document for this review','Hati ya faragha kwa ukaguzi huu')} onLoad={()=>setPrivateView(previous=>previous?.id===visiblePrivate.id?{...previous,viewed:true}:previous)} onError={()=>{clearPrivate();setFailure(new StaffAuthError(0,'unavailable'));}}/></div>}
          </div><div className="verification-zoom-controls"><Button kind="secondary" disabled={zoom<=.75} onClick={()=>setZoom(v=>Math.max(.75,v-.25))} aria-label={text('Zoom out','Punguza ukubwa')}>−</Button><output>{Math.round(zoom*100)}%</output><Button kind="secondary" disabled={zoom>=3} onClick={()=>setZoom(v=>Math.min(3,v+.25))} aria-label={text('Zoom in','Ongeza ukubwa')}>+</Button></div>
          <p className="verification-caption">{text('Clears automatically at','Hufutwa kiotomatiki saa')} {new Intl.DateTimeFormat(locale,{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(visiblePrivate.expires_at))} EAT</p>
        </>:<div className="verification-evidence-locked" aria-busy={busy}><Icon name="shield" size={44}/><strong>{busy?text('Opening private evidence…','Inafungua ushahidi wa faragha…'):text('Captured document is private','Hati iliyopigwa picha ni ya faragha')}</strong><p>{text('Purpose, permission and a current password are required. Access is audited.','Kusudi, ruhusa na nenosiri la sasa vinahitajika. Ufikiaji unarekodiwa.')}</p><Button disabled={!canDisclose||busy||!doc.evidence_available} onClick={()=>setViewPurpose(true)}>{text('View private evidence…','Tazama ushahidi wa faragha…')}</Button>
          {!canDisclose&&<p>{text('You need sensitive-data disclosure permission.','Unahitaji ruhusa ya kuona taarifa nyeti.')}</p>}{!doc.evidence_available&&<p>{text('This capture is missing or its format cannot be securely previewed. Request a supported current capture.','Picha haipo au muundo wake hauwezi kuonyeshwa kwa usalama. Omba picha mpya inayokubalika.')}</p>}</div>}
        {doc.mime==='application/pdf'&&<Hint>{text('PDF preview supports up to 10 pages. Review every page before deciding.','Hakiki ya PDF inakubali hadi kurasa 10. Kagua kila ukurasa kabla ya kuamua.')}</Hint>}
        <div className="verification-evidence-caution"><strong>{text('Confidence suggests what to check.','Uhakika huonyesha cha kukagua.')}</strong><p>{text('It is not proof of authenticity.','Si uthibitisho wa uhalisi.')}</p></div>
      </Panel>
      <div className="verification-fields-column"><Panel title={text('Captured values vs. profile','Taarifa zilizorekodiwa dhidi ya wasifu')} description={text('Check highlighted information against the image before approval','Kagua taarifa zilizoangaziwa dhidi ya picha kabla ya kuidhinisha')}>
        <div className="table-scroll"><table className="verification-field-table"><thead><tr><th scope="col" className="row-number">#</th><th scope="col">{text('Field','Taarifa')}</th><th scope="col">{text('Submitted / OCR','Iliyowasilishwa / OCR')}</th><th scope="col">{text('Profile / check','Wasifu / ukaguzi')}</th></tr></thead><tbody>
          {doc.extractions.map((row,index)=>{const raw=visiblePrivate?.extractions.find(extraction=>extraction.id===row.id);const confirmed=row.confirmed_by===session?.staff_id;return <tr key={row.id} className={row.flagged&&!confirmed?'verification-flagged':''}>
            <td className="row-number">{index+1}</td><th scope="row"><button type="button" data-field-check disabled={!canReview||!ready} onClick={()=>{if(raw)setField(raw);}}>{fieldLabel(row.field,text)}{confirmed&&<span className="verification-field-checked"><Icon name="check" size={15}/>{text('Checked','Imekaguliwa')}</span>}</button></th>
            <td>{raw?raw.extracted_value??text('Not provided','Haijatolewa'):'••••'}</td><td>{raw?raw.profile_value??text('Check from image','Kagua kwenye picha'):text('Masked','Imefichwa')}
              <span className="verification-confidence">{row.confidence===null?text('Confidence unavailable','Kiwango cha uhakika hakipatikani'):new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:0}).format(row.confidence)}{row.flagged&&!confirmed&&<span> · {text('Review required','Ukaguzi unahitajika')}</span>}</span></td>
          </tr>;})}
        </tbody></table></div>{!doc.extractions.length&&<p>{text('No extracted text is available. Review the captured evidence directly.','Hakuna maandishi yaliyotolewa. Kagua ushahidi uliopigwa picha moja kwa moja.')}</p>}
        <Hint>{text('Check each highlighted field against the captured document.','Kagua kila taarifa iliyoangaziwa dhidi ya hati iliyopigwa picha.')}</Hint>
      </Panel>
        <Panel className="verification-notice" title={text('Check highlighted information','Kagua taarifa zilizoangaziwa')}><Icon name="shield" size={24}/><p>{text('Edit from the image. Do not accept extracted expiry blindly. LATRA must match the registered vehicle and its one-year validity.','Hariri kwa kuangalia picha. Usikubali tarehe iliyosomwa bila kukagua. LATRA lazima ilingane na gari lililosajiliwa na muda wake wa mwaka mmoja.')}</p></Panel>
        {doc.kind==='licence'&&!doc.driver_details_confirmed&&<p role="status">{text('The driver must confirm all licence details before approval.','Dereva lazima athibitishe taarifa zote za leseni kabla ya kuidhinishwa.')}</p>}
        <div className="verification-decision-actions"><Button disabled={!canApprove} onClick={()=>setApprove(true)}>{text('Approve… · A','Idhinisha… · A')}</Button><Button kind="danger" disabled={!canReview||!ready} onClick={()=>setMode('reject')}>{text('Reject… · R','Kataa… · R')}</Button></div>
        {!ready&&<p className="verification-caption">{text('Open the current evidence before making a decision.','Fungua ushahidi wa sasa kabla ya kufanya uamuzi.')}</p>}
        {ready&&!checked&&<p className="verification-caption">{text('Confirm every highlighted field to enable approval.','Thibitisha kila taarifa iliyoangaziwa ili kuwezesha kuidhinisha.')}</p>}
      </div>
    </div>
    {!!caseRecord.history.length&&<Panel title={text('Decision history','Historia ya maamuzi')}><Timeline items={caseRecord.history.map(event=>({id:event.id,dateTime:event.created_at,title:`${documentLabel(caseRecord.documents.find(document=>document.id===event.document_id)?.kind??'',text)} · ${event.decision==='approved'?text('Approved','Imeidhinishwa'):text('Rejected','Imekataliwa')}`,detail:`${text('Reviewer','Mhakiki')} #${event.actor_id} · ${new Intl.DateTimeFormat(locale,{timeZone:'Africa/Dar_es_Salaam',dateStyle:'medium'}).format(new Date(event.created_at))}`}))}/></Panel>}
    {claiming&&<ConfirmDialog title={caseRecord.assigned_to?text('Reassign this case to you','Kukabidhi kesi hii upya'):text('Take ownership of this case','Chukua jukumu la kesi hii')} version={caseRecord.version} currentVersion={caseRecord.version} canConfirm={canClaim} onCancel={()=>setClaiming(false)} onConfirm={async command=>{const result=await claimCase(caseRecord.id,{version:command.version,confirmed:true,reason:command.reason},command.idempotencyKey);clearPrivate();client.setQueryData(['verification-case',caseRecord.id],result);setClaiming(false);void client.invalidateQueries({queryKey:['verification-cases']});}}/>}
    {viewPurpose&&<ConfirmDialog title={text('View private document evidence','Tazama ushahidi wa faragha')} reasonLimit={500} version={doc.version} currentVersion={doc.version} canConfirm={canDisclose&&!busy} onCancel={()=>setViewPurpose(false)} onConfirm={async command=>{setViewPurpose(false);setPrivacyCommand(command);}}/>}
    {privacyCommand&&<CriticalActionDialog action="pii.disclose" actionLabel={text('Open this private document for review','Fungua hati hii ya faragha kwa ukaguzi')} contextKey={JSON.stringify([caseRecord.id,doc.id,doc.version,privacyCommand])} onCancel={()=>setPrivacyCommand(null)} onVerified={()=>void openPrivate(privacyCommand)}/>}
    {field&&visiblePrivate&&<ReviewFieldDialog field={field} onCancel={()=>setField(null)} onSave={saveField}/>}
    {approve&&visiblePrivate&&<ConfirmDialog title={`${text('Approve','Idhinisha')} ${documentLabel(doc.kind,text).toLocaleLowerCase(locale)}`} version={visiblePrivate.document_version} currentVersion={visiblePrivate.document_version} canConfirm={canApprove}
      onCancel={()=>setApprove(false)} onConfirm={async command=>{try{const result=await decideDocument(doc.id,{version:command.version,confirmed:true,reason:command.reason,decision:'approve',confirmed_extraction_ids:doc.extractions.filter(row=>row.flagged).map(row=>row.id),disclosure_id:visiblePrivate.id},command.idempotencyKey);onDecided(result);}catch(error){fail(error);throw error;}}}/>}
  </div>;
}
