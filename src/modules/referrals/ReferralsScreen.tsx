import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslation } from 'react-i18next';
import { loadReferrals, loadReferral, loadRewardLedger, loadProgrammes, referralKeys, type Referral, type RewardEntry, type View, type Audience } from '../../api/referrals';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, KpiCard, StatusBadge, Hint } from '../../design/components';
import { Icon } from '../../design/Icon';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { DataTable } from '../../design/DataTable';
import { Tabs, TabPanel } from '../../design/Tabs';
import { LoadingState } from '../../design/States';
import { Pager } from '../administration/ListToolbar';
import './Referrals.css';
import { Select } from '../../design/Select';
import { RowActions } from '../../design/RowActions';
import { RewardQueue } from './RewardApprovals';
import { QualificationNote } from './QualificationNote';

function useCopy() { const { i18n } = useTranslation(); return { locale: i18n.language.startsWith('sw') ? 'sw-TZ' : 'en-TZ', text: (en: string, sw: string) => i18n.language.startsWith('sw') ? sw : en }; }
function useExpiry(error: unknown) { const { clear } = useStaffSession(); useEffect(() => { if (error instanceof StaffAuthError && [401,419].includes(error.status)) clear(); }, [error,clear]); }
function Failure({ retry, error }: { retry: () => void; error: unknown }) { const { text } = useCopy(); return <Panel title={text('Referral data unavailable','Taarifa za mwaliko hazipatikani')}><p role="alert">{error instanceof StaffAuthError && error.status === 403 ? text('Your access changed. Current records are hidden.','Ruhusa zako zimebadilika. Rekodi za sasa zimefichwa.') : text('The current records could not be loaded. Check your connection and reload.','Rekodi za sasa hazikuweza kupakiwa. Hakiki muunganisho na upakie tena.')}</p><Button kind="secondary" onClick={retry}>{text('Reload','Pakia tena')}</Button></Panel>; }
function State({ value }: { value: string }) { const { text } = useCopy(); const labels: Record<string,[string,string]> = { recorded:['Recorded','Imerekodiwa'], blocked:['Blocked','Imezuiwa'], disputed:['Disputed','Inabishaniwa'], pending:['Pending','Inasubiri'], qualified:['Confirmed','Imethibitishwa'], declined:['Declined','Imekataliwa'], human_review:['Manual review','Ukaguzi wa mtu'], not_requested:['Not awarded','Haijatolewa'], credited:['Confirmed','Imethibitishwa'], reversed:['Reversed','Imerejeshwa'], unconfirmed:['Unconfirmed','Haijathibitishwa'] }; return <StatusBadge status={['qualified','credited'].includes(value) ? 'success' : ['declined','blocked','unconfirmed'].includes(value) ? 'danger' : ['pending','human_review','disputed'].includes(value) ? 'pending' : 'neutral'} label={labels[value] ? text(...labels[value]) : value}/>; }
function Guardrail() { const { text } = useCopy(); return <Panel title={text('No automatic reward promise','Hakuna ahadi ya zawadi ya moja kwa moja')} className="referral-guardrail"><Icon name="shield" size={22}/><p>{text('Amounts, eligibility, reward type and limits require independent approval before enabling awards. Existing earned rewards remain unchanged.','Kiasi, ustahiki, aina ya zawadi na vikomo vinahitaji idhini huru kabla ya kuwezesha zawadi. Zawadi zilizopatikana hazibadilishwi.')}</p></Panel>; }
function useColumns(): ColumnDef<Referral>[] { const { text } = useCopy(); return [
  { id:'case', header:text('Case / referrer','Kesi / mwalikaji'), cell:({row}) => <strong>{row.original.reference} / {row.original.referrer.display_name}</strong> },
  { accessorKey:'surface', header:text('Surface','Aina'), cell:({row}) => row.original.surface === 'driver' ? text('Driver','Dereva') : row.original.surface === 'client' ? text('Client','Mteja') : text('Other','Nyingine') },
  { id:'invitee', header:text('Invitee','Mwalikwa'), cell:({row}) => row.original.invitee.display_name },
  { id:'qualification', header:text('Qualification','Ustahiki'), cell:({row}) => <State value={row.original.qualification_status}/> },
  { id:'reward', header:text('Reward','Zawadi'), cell:({row}) => <State value={row.original.reward_status}/> },
  { id:'action', header:text('Actions','Hatua'), cell:({row}) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[{ label:text('Open case','Fungua kesi'), icon:'eye', to:`/referrals/${row.original.id}`, name:text(`Open case ${row.original.reference}`,`Fungua kesi ${row.original.reference}`) }]}/> },
]; }
function Ledger({ rows, fetching, pagination }: { rows: RewardEntry[]; fetching: boolean; pagination?: { page: number; per_page: number } | undefined }) { const { text,locale } = useCopy(); const columns: ColumnDef<RewardEntry>[] = [
  { id:'case',header:text('Case','Kesi'),cell:({row}) => <Link to={`/referrals/${row.original.referral_id}`}>REF-{row.original.referral_id}</Link> },
  { accessorKey:'id',header:text('Entry','Ingizo') },
  { id:'kind',header:text('Recorded event','Tukio lililorekodiwa'),cell:({row}) => row.original.kind === 'credit' ? text('Credit','Salio') : row.original.kind === 'reversal' ? text('Reversal','Marejesho') : row.original.kind },
  { id:'amount',header:text('Amount','Kiasi'),cell:({row}) => `TZS ${new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(row.original.amount_minor/100)}` },
  { id:'reverse',header:text('Reverses entry','Hurejesha ingizo'),cell:({row}) => row.original.reverses_id ?? text('None','Hakuna') },
  { id:'date',header:text('Recorded at','Ilirekodiwa'),cell:({row}) => `${new Intl.DateTimeFormat(locale,{timeZone:'Africa/Dar_es_Salaam',dateStyle:'medium'}).format(new Date(row.original.created_at))} EAT` },
]; return <Panel title={text('Reward ledger','Daftari la zawadi')} className="referral-table"><Hint>{text('Recorded credits and reversals are separate append-only entries. These are not a cash balance or a payout confirmation.','Salio na marejesho ni maingizo tofauti yasiyobadilishwa. Hii si salio la fedha wala uthibitisho wa malipo.')}</Hint><DataTable rows={rows} columns={columns.map(c=>({...c,enableSorting:false}))} externalPagination pagination={pagination} filterable={false} loading={fetching} previousTimestamp={null} scrollLabel={text('Reward ledger table','Jedwali la daftari la zawadi')} emptyMessage={text('No reward entries match this selection.','Hakuna maingizo ya zawadi yanayolingana.')}/></Panel>; }
const queryOptions = { retry:false, refetchInterval:30_000, gcTime:0 } as const;
export function ReferralsScreen() {
  const { session } = useStaffSession(); const { text,locale } = useCopy(); const [params,setParams] = useSearchParams(); const columns = useColumns();
  const raw=params.get('view') ?? 'all'; const view: View = ['all','needs_review','ledger','programme','rewards'].includes(raw) ? raw as View : 'all';
  const rawAudience=params.get('audience') ?? 'all'; const audience: Audience = ['all','client','driver'].includes(rawAudience) ? rawAudience as Audience : 'all';
  const rawPage=Number(params.get('page') ?? 1); const page=Number.isSafeInteger(rawPage) && rawPage>0 ? rawPage : 1;
  const change=(key:string,value:string) => setParams(old=>{const next=new URLSearchParams(old); next.set(key,value); if(key!=='page') next.delete('page'); return next;});
  const list=useQuery({queryKey:referralKeys.list(view==='needs_review'?'needs_review':'all',audience,['all','needs_review'].includes(view)?page:1),queryFn:({signal})=>loadReferrals(view==='needs_review'?'needs_review':'all',audience,['all','needs_review'].includes(view)?page:1,signal),...queryOptions});
  const ledger=useQuery({queryKey:referralKeys.ledger(audience,page,''),queryFn:({signal})=>loadRewardLedger(audience,page,'',signal),enabled:view==='ledger',...queryOptions});
  const programmes=useQuery({queryKey:referralKeys.programmes(page),queryFn:({signal})=>loadProgrammes(page,signal),enabled:view==='programme',...queryOptions});
  const active=view==='ledger'?ledger:view==='programme'?programmes:list; const error=list.error ?? active.error; useExpiry(error);
  const blocked=list.isError || active.isError; const summary=blocked?null:list.data?.meta.summary; const pagination=active.data?.meta.pagination;
  return <div className="referrals-screen"><PageHeader title={text('Refer & Earn','Alika na upate')} subtitle={text('One programme for client and driver referrals · Programme terms need independent approval','Mpango mmoja kwa mialiko ya wateja na madereva · Masharti ya mpango yanahitaji idhini tofauti')}/>
    <div className="referrals-toolbar">{(session?.permissions.includes('programmes.manage') || session?.permissions.includes('programmes.approve')) && <Link className="button secondary" to="/referrals/programme">{text('Programme governance','Usimamizi wa mpango')}</Link>}<Tabs idPrefix="referrals" label={text('Referral views','Mitazamo ya mialiko')} value={view} onChange={value=>change('view',value)} items={[{id:'all',label:text('All referrals','Mialiko yote')},{id:'needs_review',label:text('Needs review','Inahitaji ukaguzi')},{id:'ledger',label:text('Reward ledger','Daftari la zawadi')},{id:'programme',label:text('Programme','Mpango')},{id:'rewards',label:text('Reward approvals','Idhini za zawadi')}]}/><Button kind="secondary" onClick={()=>change('view','programme')}>{text('View programme status','Angalia hali ya mpango')}</Button></div>
    <div className="referral-metrics">{([
      [text('Invitations','Mialiko'),summary?.invitations,text('Recorded referral cases','Kesi za mwaliko zilizorekodiwa'),'user-plus',undefined],
      [text('Awaiting qualification','Zinasubiri ustahiki'),summary?.awaiting_qualification,text('No confirmed qualification yet','Ustahiki bado haujathibitishwa'),'clock',summary?.awaiting_qualification?'amber':undefined],
      [text('Confirmed rewards','Zawadi zilizothibitishwa'),summary?.confirmed_rewards,text('Count, not a cash balance','Idadi, si salio la fedha'),'gift','green'],
      [text('Review required','Ukaguzi unahitajika'),summary?.review_required,text('Recorded holds, disputes or requests','Kesi zilizoshikiliwa, migogoro au maombi'),'alert',summary?.review_required?'red':undefined],
    ] as [string, number|undefined, string, string, 'amber'|'green'|'red'|undefined][]).map(([label,value,detail,icon,tone])=><KpiCard key={label} icon={icon} tone={tone} label={label} value={typeof value==='number'?new Intl.NumberFormat(locale).format(value):null} detail={detail} context=""/>)}</div>
    <TabPanel id={view} idPrefix="referrals">{view==='rewards'?<RewardQueue/>:<><div className="referral-filters">{view!=='programme' && <label>{text('Referral audience','Walengwa wa mwaliko')}<Select density="compact" value={audience} onChange={e=>change('audience',e.target.value)}><option value="all">{text('Clients and drivers','Wateja na madereva')}</option><option value="client">{text('Clients','Wateja')}</option><option value="driver">{text('Drivers','Madereva')}</option></Select></label>}<p className="referral-caption" role="status">{list.isFetching || active.isFetching ? text('Refreshing current records…','Inapakia rekodi za sasa…') : text('Counts reflect your permitted audience · Refreshes every 30 seconds','Idadi inahusu walengwa wenye ruhusa · Hupakia kila sekunde 30')}</p></div>
    {blocked?<Failure error={error} retry={()=>{void list.refetch(); if(view==='ledger') void ledger.refetch(); if(view==='programme') void programmes.refetch();}}/>:list.isPending || active.isPending?<LoadingState previousTimestamp={null}/>:view==='ledger'?<Ledger rows={ledger.data?.data ?? []} fetching={ledger.isFetching} pagination={ledger.data?.meta.pagination}/>:view==='programme'?<Panel title={text('Programme approval status','Hali ya idhini ya mpango')}><p>{text('Each version records its own independent approval status. Programme approval does not issue rewards.','Kila toleo linarekodi hali yake ya idhini huru. Idhini ya mpango haitoi zawadi.')}</p>{programmes.data?.data.length ? <ul>{programmes.data.data.map(item=><li key={item.id}>{text('Recorded version','Toleo lililorekodiwa')} {item.revision} · <StatusBadge status={item.terms_status==='approved'?'success':'pending'} label={item.terms_status==='approved'?text('Approved','Imeidhinishwa'):text('Not approved','Haijaidhinishwa')}/> · {item.recorded_status}</li>)}</ul>:<p>{text('No programme versions have been recorded.','Hakuna matoleo ya mpango yaliyorekodiwa.')}</p>}</Panel>:<Panel title={text('Referral cases','Kesi za mwaliko')} className="referral-table"><DataTable rows={list.data?.data ?? []} columns={columns.map(c=>({...c,enableSorting:false}))} externalPagination pagination={list.data?.meta.pagination} filterable={false} loading={list.isFetching} previousTimestamp={null} scrollLabel={text('Referral cases table','Jedwali la kesi za mwaliko')} emptyMessage={text('No referral cases match this selection.','Hakuna kesi za mwaliko zinazolingana.')}/><Hint>{text('Invitations, qualification and reward status are separate. Duplicate/self-referral checks require evidence.','Mialiko, ustahiki na hali ya zawadi ni tofauti. Ukaguzi wa urudufu au kujialika unahitaji ushahidi.')}</Hint></Panel>}
    {!blocked && pagination && <Pager page={page} last={pagination.last_page} onPage={value=>change('page',String(value))} labels={{previous:text('Previous','Iliyotangulia'),next:text('Next','Inayofuata'),page:text('Page','Ukurasa'),of:text('of','kati ya')}}/>}</>}</TabPanel><Guardrail/>
  </div>;
}
export function ReferralRecord() {
  const { referralId='' } = useParams(); const { text } = useCopy();
  const record=useQuery({queryKey:referralKeys.detail(referralId),queryFn:({signal})=>loadReferral(referralId,signal),...queryOptions});
  const ledger=useQuery({queryKey:referralKeys.ledger('all',1,referralId),queryFn:({signal})=>loadRewardLedger('all',1,referralId,signal),...queryOptions});
  useExpiry(record.error ?? ledger.error);
  if(record.isError || ledger.isError) return <Failure error={record.error ?? ledger.error} retry={()=>{void record.refetch();void ledger.refetch();}}/>;
  if(record.isPending || ledger.isPending) return <LoadingState previousTimestamp={null}/>;
  const item=record.data.data;
  return <div className="referrals-screen"><PageHeader title={item.reference} subtitle={text('Recorded attribution, qualification and reward evidence','Uhusiano, ustahiki na ushahidi wa zawadi uliorekodiwa')} above={<Breadcrumbs items={[{ label: text('Refer and earn', 'Alika na upate'), to: '/referrals' }, { label: item.reference }]}/>}/><Panel title={text('Referral record','Rekodi ya mwaliko')}><dl className="referral-facts"><dt>{text('Referrer','Mwalikaji')}</dt><dd>{item.referrer.display_name}</dd><dt>{text('Invitee','Mwalikwa')}</dt><dd>{item.invitee.display_name}</dd><dt>{text('Invitation','Mwaliko')}</dt><dd><State value={item.attribution_status}/></dd><dt>{text('Qualification','Ustahiki')}</dt><dd><State value={item.qualification_status}/><QualificationNote qualification={item.qualification}/></dd><dt>{text('Reward','Zawadi')}</dt><dd><State value={item.reward_status}/></dd></dl>{item.review_required && <p>{text('Human review is required. Viewing this record makes no decision and issues no reward.','Ukaguzi wa mtu unahitajika. Kutazama rekodi hii hakufanyi uamuzi wala kutoa zawadi.')}</p>}</Panel><Ledger rows={ledger.data.data} fetching={ledger.isFetching}/>{ledger.data.meta.pagination.last_page>1 && <Link to={`/referrals?view=ledger`}>{text('View the full reward ledger','Angalia daftari lote la zawadi')}</Link>}<Guardrail/></div>;
}

export { State, Ledger, useCopy, useExpiry, Failure };
