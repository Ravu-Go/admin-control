import { ActionToast } from '../../design/ActionToast';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadCases, type Delivery, type VerificationSummary } from '../../api/verification';
import { StaffAuthError } from '../../api/staff-auth';
import { useConsoleStream } from '../../app/useConsoleStream';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { Icon } from '../../design/Icon';
import { LoadingState } from '../../design/States';
import { PageHeader } from '../../design/PageHeader';
import { SegmentedFilter } from '../../design/SegmentedFilter';
import { Pager } from '../administration/ListToolbar';
import { documentLabel, reasonLabel, useVerificationCopy, verificationError } from './verification-copy';
import './Verification.css';
import { Select } from '../../design/Select';

export function VerificationFailure({ error, retry }: { error: unknown; retry: () => void }) {
  const { text } = useVerificationCopy();
  return <Panel title={text('Verification unavailable','Uthibitishaji haupatikani')}><p role="alert">{verificationError(error,text)}</p><Button kind="secondary" onClick={retry}>{text('Reload','Pakia tena')}</Button></Panel>;
}
export function deliveryCopy(delivery: Delivery, text: (en:string,sw:string)=>string) {
  return delivery.whatsapp === 'queued' ? text('App notice recorded. WhatsApp is queued; delivery is not yet confirmed.','Taarifa ya programu imehifadhiwa. WhatsApp iko kwenye foleni; haijathibitishwa kufika.')
    : delivery.whatsapp === 'not_configured' ? text('App notice recorded. WhatsApp delivery is not configured.','Taarifa ya programu imehifadhiwa. Utumaji wa WhatsApp haujasanidiwa.')
    : text('App notice recorded. WhatsApp was not queued because consent or a verified phone is unavailable.','Taarifa ya programu imehifadhiwa. WhatsApp haijawekwa kwenye foleni kwa sababu idhini au simu iliyothibitishwa haipatikani.');
}
export function VerificationQueue() {
  const { text } = useVerificationCopy();
  const { session, clear } = useStaffSession();
  const connection = useConsoleStream('verification', !!session?.permissions.includes('verification.read'), 'verification-cases');
  const location = useLocation();
  const navigate = useNavigate();
  const [params,setParams]=useSearchParams();
  const rawFilter=params.get('filter');
  const filter=rawFilter==='mine'||rawFilter==='overdue'?rawFilter:'all';
  const reasons=['low_confidence','name_mismatch','face_inconclusive','duplicate','tampering','appeal','automation_unavailable'];
  const reason=reasons.includes(params.get('reason')??'')?params.get('reason')??'':'';
  const rawPage=params.get('page')??'1';
  const page=/^[1-9][0-9]{0,5}$/.test(rawPage)?Number(rawPage):1;
  const change=(name:string,value:string)=>setParams(previous=>{
    const next=new URLSearchParams(previous);next.set(name,value);
    if(name!=='page')next.delete('page');return next;
  },{replace:true});
  const setPage=(value:number)=>change('page',String(value));
  const reasonSelect = useRef<HTMLSelectElement>(null);
  const [notice] = useState(() => {
    const candidate = location.state as { decision?: string; delivery?: Delivery } | null;
    return candidate?.delivery?.app === 'recorded' && ['approve','reject'].includes(candidate.decision ?? '') ? candidate : null;
  });
  const [oldestError,setOldestError] = useState<unknown>(null);
  const [opening,setOpening] = useState(false);
  const result = useQuery({ queryKey:['verification-cases',filter,reason,page], queryFn:({signal})=>loadCases({filter,reason,page},signal), retry:false, refetchInterval:connection==='live'?60_000:15_000 });
  useEffect(()=>{ if(result.error instanceof StaffAuthError && [401,419].includes(result.error.status))clear(); },[result.error,clear]);
  useEffect(()=>{ if(location.state)void navigate(location.pathname+location.search,{replace:true,state:null}); },[location.state,location.pathname,location.search,navigate]);
  const returnTo = location.pathname + location.search;
  const columns: ColumnDef<VerificationSummary>[] = [
    { id:'driver',header:text('Driver','Dereva'),cell:({row})=><Link className="verification-driver" data-review-link to={`/verification/${row.original.id}`} state={{returnTo}}>{row.original.display_name}<small>#{row.original.account_id}</small></Link> },
    { id:'document',header:text('Document','Hati'),cell:({row})=>{ const pending=row.original.documents.filter(d=>['under_review','pending'].includes(d.status));return <>{pending[0] ? documentLabel(pending[0].kind,text) : text('Review record','Rekodi ya ukaguzi')}{pending.length>1&&<small> +{pending.length-1}</small>}</>; } },
    { id:'wait',header:text('Wait / target','Muda / lengo'),cell:({row})=>{const hours=Math.max(0,Math.floor((Date.parse(result.data?.meta.server_time??row.original.queued_at)-Date.parse(row.original.queued_at))/3600000));return <span className={hours>row.original.sla_hours?'verification-overdue':''}>{hours} h / {row.original.sla_hours} h<small>{row.original.sla_proposed?text('Proposed target','Lengo linalopendekezwa'):text('Service target','Lengo la huduma')}</small></span>;} },
    { id:'reason',header:text('Escalation reason','Sababu ya ukaguzi'),cell:({row})=><>{row.original.exception_reasons.map(r=><span className="verification-reason-line" key={r}>{reasonLabel(r,text)}</span>)}</> },
    { id:'owner',header:text('Owner','Msimamizi'),cell:({row})=>row.original.assigned_to?`${text('Reviewer','Mhakiki')} #${row.original.assigned_to}`:text('Unassigned','Haijakabidhiwa') },
  ];
  return <div className="verification-screen" onKeyDown={event=>{
    if((event.target as HTMLElement).closest('input,textarea,select,dialog'))return;
    if(event.key.toLowerCase()==='f'){event.preventDefault();reasonSelect.current?.focus();}
    if(['ArrowDown','ArrowUp'].includes(event.key)){
      const links=Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('[data-review-link]'));const at=links.indexOf(document.activeElement as HTMLAnchorElement);
      if(links.length&&at>=0){event.preventDefault();links[(at+(event.key==='ArrowDown'?1:-1)+links.length)%links.length]?.focus();}
    }
  }}>
    <PageHeader title={text('Verification exceptions','Masuala ya uthibitishaji')} subtitle={text('Only uncertain checks and appeals · Oldest first · Service targets are marked when proposed','Ukaguzi usio na uhakika na rufaa · Za zamani kwanza · Malengo yanayopendekezwa yamewekewa alama')}
      meta={<span className="header-chip" role="status">{connection==='live'?text('Live updates','Masasisho mubashara'):connection==='connecting'?text('Connecting…','Inaunganisha…'):text('Polling every 15 seconds','Inasasisha kila sekunde 15')}</span>}
      action={<Button disabled={result.isPending||result.isError||!result.data?.data.length||opening} onClick={async()=>{
        setOpening(true);setOldestError(null);
        try{const oldest=page===1?result.data:await loadCases({filter,reason,page:1});if(oldest?.data[0])navigate(`/verification/${oldest.data[0].id}`,{state:{returnTo}});}catch(error){setOldestError(error);}finally{setOpening(false);}
      }}>{text('Review oldest','Kagua ya zamani zaidi')}</Button>}/>
    {notice?.delivery&&<ActionToast message={`${text('Document decision recorded.','Uamuzi wa hati umerekodiwa.')} ${deliveryCopy(notice.delivery,text)}`}/>}
    {oldestError!==null&&<p role="alert">{verificationError(oldestError,text)}</p>}
    <div className="verification-filters"><SegmentedFilter label={text('Review queue','Foleni ya ukaguzi')} value={filter} onChange={value=>change('filter',value)} options={[{id:'all',label:text('All reasons','Sababu zote')},{id:'overdue',label:text('Overdue','Zilizochelewa')},{id:'mine',label:text('Assigned to me','Nilizokabidhiwa')}]}/>
      <label>{text('Escalation reason','Sababu ya ukaguzi')}<Select density="compact" ref={reasonSelect} value={reason} onChange={e=>change('reason',e.target.value)}><option value="">{text('All reasons','Sababu zote')}</option>{['low_confidence','name_mismatch','face_inconclusive','duplicate','tampering','appeal','automation_unavailable'].map(r=><option key={r} value={r}>{reasonLabel(r,text)}</option>)}</Select></label></div>
    {result.isPending?<LoadingState previousTimestamp={null}/>:result.isError?<VerificationFailure error={result.error} retry={()=>void result.refetch()}/>:<Panel title={text('Human-review queue','Foleni ya ukaguzi wa mtu')} className="verification-queue-panel">
      <DataTable rows={result.data.data} columns={columns} externalPagination pagination={result.data.meta.pagination} filterable={false} loading={result.isFetching} previousTimestamp={null}/>
      <p className="verification-caption">{result.data.meta.pagination.total} {text('cases · ↑/↓ Move between drivers · Enter Review · F Reason filter · No bulk document decisions','kesi · ↑/↓ Chagua dereva · Enter Kagua · F Chujio · Hakuna maamuzi ya pamoja')}</p>
      <Pager page={page} last={result.data.meta.pagination.last_page} onPage={setPage} labels={{previous:text('Previous','Iliyotangulia'),next:text('Next','Inayofuata'),page:text('Page','Ukurasa'),of:text('of','kati ya')}}/>
    </Panel>}
    <Panel title={text('Required: NIDA, licence, police report and profile photograph','Lazima: NIDA, leseni, taarifa ya polisi na picha ya wasifu')} className="verification-notice">
      <Icon name="shield" size={24}/><p>{text('LATRA is also required for bodas and bajajis: one year, bound to the registered vehicle. Vehicle insurance is optional and never blocks dispatch.','LATRA pia ni lazima kwa boda na bajaji: mwaka mmoja na inahusishwa na gari lililosajiliwa. Bima ya gari ni ya hiari na haizuii ugawaji wa safari.')}</p>
    </Panel>
  </div>;
}
