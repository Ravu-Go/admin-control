import { ActionToast } from '../../design/ActionToast';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { StaffAuthError } from '../../api/staff-auth';
import { declineOfferRequest, loadOfferContext, loadOfferRequests, offerCommand, proposeOfferRequest, offerGovernanceKeys, pauseGovernedOffer, type OfferAction, type OfferContext, type OfferFields, type OfferProposal, type OfferPublication, type OfferRequest } from '../../api/offer-governance';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel, StatusBadge, type ConfirmedCommand, Hint } from '../../design/components';
import { ProtectedOfferAction } from './ProtectedOfferAction';
import { PageHeader } from '../../design/PageHeader';
import { Breadcrumbs } from '../../design/Breadcrumbs';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { Pager } from '../administration/ListToolbar';
import { PartnerRecordTabs } from './PartnerRecordTabs';
import { RedemptionList } from './OffersPanels';
import { Failure } from './PartnersScreen';
import { blockerLabel, eatDate, useCopy, useExpiry, type Text } from './partner-copy';
import './Partners.css';
import './OfferGovernance.css';
import { Select } from '../../design/Select';
import { RowActions } from '../../design/RowActions';

const blank: OfferFields = { title: { en: '', sw: '' }, terms: { en: '', sw: '' }, audience: null, eligible_plans: null, redemption_limit: null, starts_at: null, ends_at: null };
type PartnerProof = OfferContext['data']['partner'];
const localDate = (value: string | null) => value ? new Date(Date.parse(value) + 3 * 3_600_000).toISOString().slice(0, 16) : '';
const instant = (value: string) => value ? `${value}:00+03:00` : null;
const languageOf = (sw: boolean): 'en' | 'sw' => sw ? 'sw' : 'en';
function statusLabel(status: OfferProposal['status'], text: Text) {
  return { draft: text('Draft · inactive', 'Rasimu · haitumiki'), pending: text('Awaiting review', 'Inasubiri ukaguzi'), approved: text('Approved · not published', 'Imeidhinishwa · haijachapishwa'), rejected: text('Rejected', 'Imekataliwa'), published: text('Published', 'Imechapishwa') }[status];
}
function missingLabel(value: string, text: Text) {
  const labels: Record<string, string> = {
    'title.en': text('English benefit', 'Faida kwa Kiingereza'), 'title.sw': text('Swahili benefit', 'Faida kwa Kiswahili'),
    'terms.en': text('English terms', 'Masharti kwa Kiingereza'), 'terms.sw': text('Swahili terms', 'Masharti kwa Kiswahili'),
    audience: text('Audience', 'Walengwa'), eligible_plans: text('Tier eligibility', 'Ustahiki wa madaraja'), active_membership_plans: text('Choose currently active tiers', 'Chagua madaraja yanayotumika'),
    redemption_limit: text('Redemption limit', 'Kikomo cha matumizi'), starts_at: text('Start date', 'Tarehe ya kuanza'), ends_at: text('A valid future end date', 'Tarehe halali ya mwisho ijayo'),
  };
  return labels[value] ?? value;
}

export function OfferGovernance() {
  const { partnerId = '' } = useParams(); const { text } = useCopy(); const { session, clear } = useStaffSession();
  const [params, setParams] = useSearchParams(); const client = useQueryClient(); const [denied, setDenied] = useState(false);
  const [pause, setPause] = useState<OfferPublication | null>(null); const [notice, setNotice] = useState('');
  const onDenied = (status: number) => { if ([401, 419].includes(status)) clear(); setDenied(true); client.removeQueries({ queryKey: offerGovernanceKeys.all(partnerId) }); };
  const raw = Number(params.get('page') ?? 1); const page = Number.isSafeInteger(raw) && raw > 0 ? raw : 1;
  const query = useQuery({ queryKey: offerGovernanceKeys.list(partnerId, page), queryFn: async ({ signal }) => { try { return await loadOfferContext(partnerId, page, signal); } catch (error) { if (error instanceof StaffAuthError && [401, 403, 419].includes(error.status)) onDenied(error.status); throw error; } }, retry: false, gcTime: 0, refetchInterval: 30_000, enabled: !denied });
  useExpiry(query.error);
  const accessLost = query.error instanceof StaffAuthError && [401, 403, 419].includes(query.error.status);
  if (denied || accessLost || query.isError && !query.data) return <Failure error={denied ? new StaffAuthError(403, 'forbidden') : query.error} retry={() => { setDenied(false); void query.refetch(); }}/>;
  if (query.isPending || !query.data) return <LoadingState previousTimestamp={null}/>;
  const data = query.data.data; const selected = params.get('draft');
  const row = data.drafts.find(item => item.id === selected) ?? null;
  const view = params.get('view') === 'history' ? 'history' : params.get('view') === 'redemptions' ? 'redemptions' : 'offers';
  const manage = session?.permissions.includes('marketplace.manage') ?? false; const approve = session?.permissions.includes('marketplace.approve') ?? false;
  const choose = (id: string) => setParams(old => { const next = new URLSearchParams(old); next.set('draft', id); next.set('view', 'offers'); return next; });
  const closeEditor = () => setParams(old => { const next = new URLSearchParams(old); next.delete('draft'); return next; });
  const saved = async (record: OfferProposal) => {
    await client.invalidateQueries({ queryKey: offerGovernanceKeys.all(partnerId) });
    await client.invalidateQueries({ queryKey: ['offers'] });
    setParams(old => { const next = new URLSearchParams(old); next.set('page', '1'); next.set('draft', record.id); next.set('view', 'offers'); return next; });
  };
  const publication = pause ? data.drafts.find(item => item.publication?.id === pause.id)?.publication : null;
  const canPause = !!pause && approve && !query.isError && !query.isFetching && publication?.status === 'published' && publication.version === pause.version;
  return <div className="partners-screen offer-governance">
    <PageHeader title={`${data.partner.name} · ${text('Partner record', 'Rekodi ya mshirika')}`} subtitle={data.partner.category}
      above={<Breadcrumbs items={[{ label: text('Partners and offers', 'Washirika na ofa'), to: '/partners' }, { label: data.partner.name }]}/>}
      action={approve && row?.publication?.status === 'published' ? <Button kind="secondary" disabled={query.isError || query.isFetching} onClick={() => setPause(row.publication)}>{text('Pause offer…', 'Sitisha ofa…')} #{row.publication.id}</Button> : undefined}/>
    <div className="offer-navigation"><PartnerRecordTabs partnerId={partnerId} active={view} query={params}/>{view === 'offers' && <div className="offer-toolbar">
        {selected !== null ? <Button kind="secondary" onClick={closeEditor}>← {text('All offers', 'Ofa zote')}</Button>
          : manage && <Button onClick={() => choose('new')}>{text('Add offer', 'Ongeza ofa')}</Button>}
        <Button kind="secondary" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>{text('Reload', 'Pakia upya')}</Button></div>}</div>
    {notice && <ActionToast message={notice}/>}
    {query.isError && <Failure error={query.error} retry={() => { void query.refetch(); }}/>}
    {view === 'offers' && selected === null && <PartnerOfferList partner={data.partner} rows={data.drafts} canAdd={manage} onOpen={choose} onChanged={saved} onDenied={onDenied}/>}
    {view === 'offers' && selected !== null && <>
      {selected !== 'new' && !row ? <Panel title={text('Draft unavailable', 'Rasimu haipatikani')}><p>{text('Choose a draft on this page or load another page.', 'Chagua rasimu kwenye ukurasa huu au pakia ukurasa mwingine.')}</p></Panel>
        : !row && !manage ? <Panel title={text('No offer draft selected', 'Hakuna rasimu ya ofa iliyochaguliwa')}><p>{text('Choose a submitted draft to review. No offer has been published from this view.', 'Chagua rasimu iliyowasilishwa ili ukague. Hakuna ofa iliyochapishwa kutoka hapa.')}</p></Panel>
          : <OfferEditor key={row?.id ?? 'new'} partner={data.partner} live={row} plans={data.plans} unavailable={query.isError} canCreate={manage} onSaved={saved} onDenied={onDenied}/>}
    </>}
    {view === 'history' && <OfferHistory rows={data.drafts} onOpen={choose}/>}
    {(view === 'history' || view === 'offers' && selected === null) && <Pager page={page} last={data.pagination.last_page} onPage={value => setParams(old => { const next = new URLSearchParams(old); next.set('page', String(value)); next.delete('draft'); return next; })}
      labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/ >}
    {view !== 'history' && <RedemptionList partnerId={partnerId} evidence/>}
    {pause && <ProtectedOfferAction title={text(`Pause offer #${pause.id}`, `Sitisha ofa #${pause.id}`)} permission="marketplace.approve" contextKey={`pause:${pause.id}:${pause.version}`} version={pause.version} currentVersion={publication?.version ?? -1} valid={canPause} onCancel={() => setPause(null)} execute={async command => {
      try { await pauseGovernedOffer(pause, command); setPause(null); setNotice(text('Offer paused. Issued terms and confirmed savings are unchanged.', 'Ofa imesitishwa. Masharti yaliyotolewa na akiba iliyothibitishwa havijabadilika.')); await client.invalidateQueries({ queryKey: offerGovernanceKeys.all(partnerId) }); await client.invalidateQueries({ queryKey: ['offers'] }); }
      catch (error) { if (error instanceof StaffAuthError && [401, 403, 419].includes(error.status)) onDenied(error.status); throw error; }
    }}/ >}
  </div>;
}

function OfferEditor({ partner, live, plans, unavailable, canCreate, onSaved, onDenied }: {
  partner: PartnerProof; live: OfferProposal | null; plans: OfferContext['data']['plans']; unavailable: boolean; canCreate: boolean;
  onSaved: (row: OfferProposal) => Promise<void>; onDenied: (status: number) => void;
}) {
  const { text, sw } = useCopy(); const { session } = useStaffSession(); const client = useQueryClient();
  const [source, setSource] = useState(live); const [openedPartner, setOpenedPartner] = useState(partner.version);
  const [fields, setFields] = useState<OfferFields>(live?.fields ?? blank); const [language, setLanguage] = useState<'en' | 'sw'>(languageOf(sw));
  const [limit, setLimit] = useState(live?.fields.redemption_limit == null ? '' : String(live.fields.redemption_limit));
  const [policy, setPolicy] = useState(live?.fields.eligible_plans == null ? '' : live.fields.eligible_plans.length ? 'selected' : 'all');
  const [action, setAction] = useState<OfferAction | null>(null); const [notice, setNotice] = useState('');
  const owner = session?.is_super_admin === true;
  const stale = source?.version !== live?.version || openedPartner !== partner.version;
  const editable = (!source && canCreate || !!live?.can_edit) && !stale && !unavailable && !action;
  const limitValid = limit === '' || /^\d{1,7}$/.test(limit) && Number(limit) >= 1 && Number(limit) <= 1_000_000;
  const payload: OfferFields = { ...fields, redemption_limit: limit === '' ? null : Number(limit) };
  const dirty = JSON.stringify(payload) !== JSON.stringify(source?.fields ?? blank);
  const dateValid = !fields.starts_at || !fields.ends_at || Date.parse(fields.ends_at) > Date.parse(fields.starts_at);
  const set = <K extends keyof OfferFields>(key: K, value: OfferFields[K]) => setFields(old => ({ ...old, [key]: value }));
  const reload = () => { setSource(live); setOpenedPartner(partner.version); setFields(live?.fields ?? blank); setLimit(live?.fields.redemption_limit == null ? '' : String(live.fields.redemption_limit)); setPolicy(live?.fields.eligible_plans == null ? '' : live.fields.eligible_plans.length ? 'selected' : 'all'); setAction(null); };
  const allowed = !stale && !unavailable && limitValid && dateValid && (action === 'create' ? canCreate : action === 'edit' ? !!live?.can_edit : action === 'submit' ? !!live?.can_submit && !dirty : action === 'approve' ? !!live?.can_approve : action === 'reject' ? !!live?.can_review : action === 'publish' ? !!live?.can_publish && !dirty : action?.includes('-') ? !!live?.can_review_copy && !dirty : false);
  const titles: Record<OfferAction, string> = {
    create: text('Save inactive offer draft', 'Hifadhi rasimu ya ofa isiyotumika'), edit: text('Save offer draft', 'Hifadhi rasimu ya ofa'),
    submit: owner ? text('Submit with owner approval', 'Wasilisha kwa idhini yako') : text('Submit offer for review', 'Wasilisha ofa kwa ukaguzi'),
    approve: text('Approve offer terms', 'Idhinisha masharti ya ofa'), reject: text('Return offer for changes', 'Rudisha ofa kwa marekebisho'), publish: text('Publish offer', 'Chapisha ofa'),
    'approve-en': text('Approve English copy', 'Idhinisha maandishi ya Kiingereza'), 'approve-sw': text('Approve Swahili copy', 'Idhinisha maandishi ya Kiswahili'),
    'reject-en': text('Return English copy', 'Rudisha maandishi ya Kiingereza'), 'reject-sw': text('Return Swahili copy', 'Rudisha maandishi ya Kiswahili'),
  };
  const execute = async (command: ConfirmedCommand) => {
    try {
      const row = await offerCommand(partner.id, action!, source, payload, openedPartner, command);
      setAction(null); setSource(row); setFields(row.fields); setLimit(row.fields.redemption_limit === null ? '' : String(row.fields.redemption_limit));
      setNotice(text('Offer change recorded. No redemption was confirmed and no saving was credited.', 'Mabadiliko ya ofa yamerekodiwa. Hakuna matumizi yaliyothibitishwa wala akiba iliyoongezwa.'));
      await onSaved(row);
    } catch (error) {
      if (error instanceof StaffAuthError && [401, 403, 419].includes(error.status)) onDenied(error.status);
      if (error instanceof StaffAuthError && error.status === 409) void client.invalidateQueries({ queryKey: offerGovernanceKeys.all(partner.id) });
      throw error;
    }
  };
  const selectTier = (code: string, checked: boolean) => { const next = new Set(fields.eligible_plans ?? []); if (checked) next.add(code); else next.delete(code); set('eligible_plans', next.size ? [...next].sort() : null); };
  const tierChoices = [...plans, ...(fields.eligible_plans ?? []).filter(code => !plans.some(plan => plan.code === code)).map(code => ({ code, name: text('Unavailable tier', 'Daraja halipatikani') }))];
  return <>
    {notice && <ActionToast message={notice}/>}
    {stale && <Panel title={text('Offer or partner changed', 'Ofa au mshirika amebadilika')}><p>{text('Your unsaved edits are retained. Reload the current record before making another decision.', 'Marekebisho yako ambayo hayajahifadhiwa yamehifadhiwa hapa. Pakia rekodi ya sasa kabla ya kufanya uamuzi mwingine.')}</p><Button onClick={reload}>{text('Reload and discard local edits', 'Pakia na uondoe marekebisho ya hapa')}</Button></Panel>}
    <div className="offer-governance-grid">
      <Panel title={text('Offer draft', 'Rasimu ya ofa')} description={text('Preview what members will see', 'Hakiki wanachama watakachoona')}>
        <div className="offer-editor-heading"><StatusBadge status={source?.status === 'published' || source?.status === 'approved' ? 'success' : source?.status === 'rejected' ? 'danger' : source?.status === 'pending' ? 'pending' : 'neutral'} label={source ? statusLabel(source.status, text) : text('New · inactive', 'Mpya · haitumiki')}/><div className="offer-language" aria-label={text('Copy language', 'Lugha ya maandishi')}>{(['en', 'sw'] as const).map(value => <Button key={value} kind="ghost" aria-pressed={language === value} onClick={() => setLanguage(value)}>{value.toUpperCase()}</Button>)}</div></div>
        <fieldset className="offer-fields" disabled={!editable}>
          <label>{text('Benefit and exact saving', 'Faida na akiba kamili')} · {language.toUpperCase()}<input maxLength={255} value={fields.title[language]} placeholder={text('Enter proposed offer terms', 'Weka masharti ya ofa yanayopendekezwa')} onChange={event => set('title', { ...fields.title, [language]: event.target.value })}/></label>
          <details className="offer-terms" open={!source || source.missing_fields.some(value => value.startsWith('terms.'))}><summary>{text('Member terms · EN / SW', 'Masharti kwa wanachama · EN / SW')}</summary><label>{text('Member terms', 'Masharti kwa wanachama')} · {language.toUpperCase()}<textarea maxLength={4000} value={fields.terms[language]} onChange={event => set('terms', { ...fields.terms, [language]: event.target.value })}/></label></details>
          <div className="offer-pair"><label>{text('Eligible audience', 'Walengwa wanaostahiki')}<Select value={fields.audience ?? ''} onChange={event => set('audience', (event.target.value || null) as OfferFields['audience'])}><option value="">{text('Select audience', 'Chagua walengwa')}</option><option value="all">{text('Clients and drivers', 'Wateja na madereva')}</option><option value="clients">{text('Clients', 'Wateja')}</option><option value="drivers">{text('Drivers', 'Madereva')}</option></Select></label>
            <label>{text('Validity end date · EAT', 'Tarehe ya mwisho · EAT')}<input type="datetime-local" value={localDate(fields.ends_at)} onChange={event => set('ends_at', instant(event.target.value))}/></label></div>
          <details className="offer-settings" open={!source || source.missing_fields.some(value => ['eligible_plans', 'redemption_limit', 'starts_at'].includes(value))}><summary>{text('Eligibility, capacity and start date', 'Ustahiki, kikomo na tarehe ya kuanza')}</summary>
            <div className="offer-pair"><label>{text('Start date · EAT', 'Tarehe ya kuanza · EAT')}<input type="datetime-local" value={localDate(fields.starts_at)} onChange={event => set('starts_at', instant(event.target.value))}/></label><label>{text('Redemption limit', 'Kikomo cha matumizi')}<input inputMode="numeric" value={limit} aria-invalid={!limitValid} placeholder={text('Not configured', 'Hakijawekwa')} onChange={event => setLimit(event.target.value)}/></label></div>
            <label>{text('Tier eligibility', 'Ustahiki wa madaraja')}<Select value={policy} onChange={event => { const next = event.target.value; setPolicy(next); set('eligible_plans', next === 'all' ? [] : null); }}><option value="">{text('Not configured', 'Haujawekwa')}</option><option value="all">{text('All eligible members', 'Wanachama wote wanaostahiki')}</option><option value="selected">{text('Selected active tiers', 'Madaraja maalum yanayotumika')}</option></Select></label>
            {policy === 'selected' && <div className="offer-tiers">{tierChoices.length ? tierChoices.map(plan => <label key={plan.code}><input type="checkbox" checked={fields.eligible_plans?.includes(plan.code) ?? false} onChange={event => selectTier(plan.code, event.target.checked)}/>{plan.name} · {plan.code}</label>) : <p>{text('No active tiers are configured.', 'Hakuna madaraja yanayotumika yaliyowekwa.')}</p>}{!fields.eligible_plans?.length && <small>{text('Choose at least one tier. An empty selection stays unconfigured.', 'Chagua angalau daraja moja. Bila chaguo, ustahiki haujawekwa.')}</small>}</div>}
          </details>
        </fieldset>
        {(!limitValid || !dateValid) && <p role="alert">{text('Use a whole limit from 1 to 1,000,000 and an end date after the start date.', 'Tumia kikomo kamili kuanzia 1 hadi 1,000,000 na tarehe ya mwisho baada ya kuanza.')}</p>}
        {(!source || source.can_edit) && <div className="offer-actions"><Button kind="secondary" disabled={!editable || !limitValid || !dateValid || !!source && !dirty && source.source_current} onClick={() => setAction(source ? 'edit' : 'create')}>{text('Save draft', 'Hifadhi rasimu')}</Button><span className="offer-caption">{text('Saving does not publish an offer.', 'Kuhifadhi hakuchapishi ofa.')}</span></div>}
      </Panel>
      <Panel title={text('Listing controls', 'Masharti ya uorodheshaji')} description={text('Verification and approved bilingual terms', 'Uthibitisho na masharti ya lugha mbili yaliyoidhinishwa')}>
        <ul className="offer-checks"><li>{text('Contact, address and licence verification · required', 'Uthibitisho wa mawasiliano, anwani na leseni · unahitajika')}</li><li>{text('Member consent evidence required', 'Ushahidi wa ridhaa ya mwanachama unahitajika')}</li><li>{text('English and Swahili copy required', 'Maandishi ya Kiingereza na Kiswahili yanahitajika')}</li><li>{owner ? text('Approval · Super Administrator', 'Idhini · Msimamizi mkuu') : text('Approval · independent marketplace reviewer', 'Idhini · mkaguzi huru wa soko')}</li></ul>
        {partner.blockers.length > 0 && <div className="offer-blockers"><strong>{text('Partner requirements', 'Mahitaji ya mshirika')}</strong><ul>{partner.blockers.map(value => <li key={value}>{blockerLabel(value, text)}</li>)}</ul><Link to={`/partners/${encodeURIComponent(partner.id)}`}>{text('Open business verification', 'Fungua uthibitisho wa biashara')}</Link></div>}
        {source && !source.source_current && <p role="alert">{source.status === 'draft' ? text('Partner proof changed. Review the current business record, then save the draft again.', 'Ushahidi wa mshirika umebadilika. Kagua rekodi ya sasa ya biashara, kisha hifadhi rasimu tena.') : text('Partner proof changed. Create a new draft against current verification before publishing again.', 'Ushahidi wa mshirika umebadilika. Tengeneza rasimu mpya kwa uthibitisho wa sasa kabla ya kuchapisha tena.')}</p>}
        {source?.missing_fields.length ? <div className="offer-blockers"><strong>{text('Still required', 'Bado inahitajika')}</strong><ul>{source.missing_fields.map(value => <li key={value}>{missingLabel(value, text)}</li>)}</ul></div> : null}
        {source && <div className="offer-copy-reviews">{source.language_reviews.map(review => <div key={review.language}><strong>{review.language.toUpperCase()}</strong><StatusBadge status={!dirty && review.status === 'approved' ? 'success' : review.status === 'rejected' ? 'danger' : 'neutral'} label={dirty ? text('Changed · needs review', 'Imebadilika · inahitaji ukaguzi') : review.status === 'approved' ? text('Approved', 'Imeidhinishwa') : review.status === 'rejected' ? text('Changes requested', 'Marekebisho yameombwa') : text('Not reviewed', 'Haijakaguliwa')}/>{live?.can_review_copy && !owner && <div className="offer-actions">{review.status !== 'approved' && <Button kind="secondary" disabled={stale || unavailable || dirty || !!action} onClick={() => setAction(`approve-${review.language}`)}>{text('Approve', 'Idhinisha')} {review.language.toUpperCase()}</Button>}<Button kind="ghost" disabled={stale || unavailable || dirty || !!action} onClick={() => setAction(`reject-${review.language}`)}>{text('Request changes', 'Omba marekebisho')}</Button></div>}</div>)}</div>}
        <div className="offer-decisions">
          {source?.status === 'draft' && live?.can_edit && <Button kind={owner && live?.can_publish ? 'secondary' : 'primary'} disabled={!live?.can_submit || dirty || stale || unavailable || !!action} onClick={() => setAction('submit')}>{owner ? text('Submit with owner approval…', 'Wasilisha kwa idhini yako…') : text('Submit offer for review…', 'Wasilisha ofa kwa ukaguzi…')}</Button>}
          {live?.can_review && <div className="offer-actions"><Button kind="secondary" disabled={stale || unavailable || !!action} onClick={() => setAction('reject')}>{text('Request changes…', 'Omba marekebisho…')}</Button><Button kind={owner && live?.can_publish ? 'secondary' : 'primary'} disabled={!live.can_approve || stale || unavailable || !!action} onClick={() => setAction('approve')}>{text('Approve offer…', 'Idhinisha ofa…')}</Button></div>}
          {live?.can_publish && <Button disabled={dirty || stale || unavailable || !!action} onClick={() => setAction('publish')}>{text('Publish offer…', 'Chapisha ofa…')}</Button>}
        </div>
        <Hint>{owner ? text('Your note is optional for publication. Complete terms, verification, confirmation and a fresh password check are still required.', 'Maelezo yako ni ya hiari kwa uchapishaji. Masharti kamili, uthibitisho, ridhaa na uhakiki mpya wa nenosiri bado vinahitajika.') : text('Another staff member reviews both languages and the submitted terms. Publishing is a separate decision.', 'Mfanyakazi mwingine hukagua lugha zote mbili na masharti yaliyowasilishwa. Uchapishaji ni uamuzi tofauti.')}</Hint>
        <details className="offer-preview"><summary>{text('Preview both languages', 'Hakiki lugha zote mbili')}</summary>{(['en', 'sw'] as const).map(value => <div key={value} lang={value}><strong>{value.toUpperCase()} · {fields.title[value] || text('No benefit drafted', 'Hakuna faida iliyoandaliwa')}</strong><p>{fields.terms[value] || text('No terms drafted.', 'Hakuna masharti yaliyoandaliwa.')}</p></div>)}</details>
      </Panel>
    </div>
    {action && <ProtectedOfferAction key={JSON.stringify([action, source?.id, source?.version, openedPartner, payload])} title={titles[action]} permission={['create', 'edit', 'submit'].includes(action) ? 'marketplace.manage' : 'marketplace.approve'} reasonOptional={!action.startsWith('reject')} contextKey={JSON.stringify([action, source?.id, source?.request_hash, openedPartner, payload])} version={source?.version ?? openedPartner} currentVersion={source ? live?.version ?? -1 : partner.version} valid={allowed} onCancel={() => setAction(null)} execute={execute}/>}
  </>;
}

function OfferHistory({ rows, onOpen }: { rows: OfferProposal[]; onOpen: (id: string) => void }) {
  const { text } = useCopy();
  const columns: ColumnDef<OfferProposal>[] = [
    { id: 'draft', header: text('Draft', 'Rasimu'), cell: ({ row }) => <Button kind="ghost" onClick={() => onOpen(row.original.id)}>#{row.original.id}</Button> },
    { accessorKey: 'version', header: text('Version', 'Toleo') },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row }) => statusLabel(row.original.status, text) },
    { id: 'maker', header: text('Proposer', 'Mpendekezaji'), cell: ({ row }) => `#${row.original.requested_by}` },
    { id: 'reviewer', header: text('Reviewer', 'Mkaguzi'), cell: ({ row }) => row.original.reviewed_by ? `#${row.original.reviewed_by}` : text('Not reviewed', 'Haijakaguliwa') },
    { id: 'publication', header: text('Published offer', 'Ofa iliyochapishwa'), cell: ({ row }) => row.original.publication ? `#${row.original.publication.id} · ${row.original.publication.status === 'paused' ? text('Paused', 'Imesitishwa') : text('Published', 'Imechapishwa')}` : text('Not published', 'Haijachapishwa') },
  ];
  return <Panel title={text('Offer proposal history', 'Historia ya mapendekezo ya ofa')} description={text('Published terms and earlier decisions are retained', 'Masharti yaliyochapishwa na maamuzi ya awali yanahifadhiwa')}><DataTable rows={rows} columns={columns} scrollLabel={text('Offer proposal history table', 'Jedwali la historia ya mapendekezo ya ofa')} filterable={false} externalPagination previousTimestamp={null}/></Panel>;
}


type Origin = { kind: 'partner' | 'staff' | 'unknown'; request?: OfferRequest };
function originOf(draft: OfferProposal, requests: { requests: OfferRequest[]; complete: boolean } | undefined): Origin {
  if (!requests) return { kind: 'unknown' };
  const request = requests.requests.find(item => item.draft_id === draft.id);
  // A proposal made from a shop owner's request keeps the request's draft_id. Without every request loaded, an unmatched proposal is not proven staff-made.
  return request ? { kind: 'partner', request } : requests.complete ? { kind: 'staff' } : { kind: 'unknown' };
}

/** Every proposal for this partner, whether its shop owner sent it from the merchant app or Ravu staff drafted it. The draft form opens only from here. */
type RequestAction = { item: OfferRequest; kind: 'publish' | 'propose' | 'decline' };
type OfferRow = { kind: 'draft'; draft: OfferProposal } | { kind: 'request'; request: OfferRequest };
function PartnerOfferList({ partner, rows, canAdd, onOpen, onChanged, onDenied }: {
  partner: PartnerProof; rows: OfferProposal[]; canAdd: boolean; onOpen: (id: string) => void;
  onChanged: (row: OfferProposal) => Promise<void>; onDenied: (status: number) => void;
}) {
  const { text, sw } = useCopy(); const { session } = useStaffSession(); const client = useQueryClient();
  const partnerId = partner.id;
  const requests = useQuery({ queryKey: ['partners', 'offer-requests'], queryFn: ({ signal }) => loadOfferRequests(signal), retry: false, refetchInterval: 30_000 });
  const [act, setAct] = useState<RequestAction | null>(null); const [notice, setNotice] = useState('');
  const manage = session?.permissions.includes('marketplace.manage') ?? false;
  // A Super Administrator publishes a partner's request directly; the API still checks complete terms and partner proof.
  const owner = session?.is_super_admin === true && manage && (session?.permissions.includes('marketplace.approve') ?? false);
  const known = requests.data;
  const mine = (known?.requests ?? []).filter(item => item.partner?.id === partnerId);
  // The partner's own published offers are listed as they are; only requests not yet live wait for staff.
  const listed = mine.filter(item => item.listed_offer);
  const waiting = mine.filter(item => item.status === 'submitted' && !item.listed_offer);
  const current = act ? waiting.find(item => item.id === act.item.id) : undefined;
  const actionTitle = (value: RequestAction) => ({
    publish: text(`Publish “${title(value.item.title)}” now`, `Chapisha “${title(value.item.title)}” sasa`),
    propose: text(`Turn “${title(value.item.title)}” into a proposal`, `Badilisha “${title(value.item.title)}” kuwa pendekezo`),
    decline: text(`Decline “${title(value.item.title)}”`, `Kataa “${title(value.item.title)}”`),
  })[value.kind];
  const execute = async (command: ConfirmedCommand) => {
    if (!act) return;
    try {
      if (act.kind === 'decline') {
        await declineOfferRequest(act.item, command);
        setAct(null); setNotice(text('Request declined. The partner sees your reason.', 'Ombi limekataliwa. Mshirika ataona sababu yako.'));
        await client.invalidateQueries({ queryKey: ['partners', 'offer-requests'] });
        return;
      }
      // The request list refreshes every 30 seconds, so it often holds a newer partner version than this page.
      const latest = Math.max(partner.version, current?.partner?.version ?? 0);
      const result = await proposeOfferRequest(act.item, { id: partner.id, version: latest }, act.kind === 'publish', command);
      setAct(null);
      setNotice(result.published ? text('Offer published. Members can use it from its start date.', 'Ofa imechapishwa. Wanachama wanaweza kuitumia kuanzia tarehe yake ya kuanza.')
        : act.kind === 'publish' ? text('Proposal created, not published yet: complete the terms it still needs, then publish.', 'Pendekezo limeundwa, bado halijachapishwa: kamilisha masharti yanayohitajika, kisha uchapishe.')
          : text('Proposal created from the partner request.', 'Pendekezo limeundwa kutoka ombi la mshirika.'));
      await client.invalidateQueries({ queryKey: ['partners', 'offer-requests'] });
      if (result.published) await client.invalidateQueries({ queryKey: offerGovernanceKeys.all(partnerId) }); else await onChanged(result.proposal);
    } catch (error) {
      if (error instanceof StaffAuthError && [401, 403, 419].includes(error.status)) onDenied(error.status);
      if (error instanceof StaffAuthError && error.status === 409) { void client.invalidateQueries({ queryKey: ['partners', 'offer-requests'] }); void client.invalidateQueries({ queryKey: offerGovernanceKeys.all(partnerId) }); }
      throw error;
    }
  };
  const title = (copy: { en: string; sw: string }) => (sw ? copy.sw || copy.en : copy.en || copy.sw);
  const when = (value: string | null) => value ? eatDate(value) : text('Not set', 'Haijawekwa');
  const status = (row: OfferProposal) => row.publication
    ? <StatusBadge status={row.publication.status === 'published' ? 'success' : 'danger'} label={row.publication.status === 'published' ? text('Live', 'Inatumika') : text('Paused', 'Imesitishwa')}/>
    : <StatusBadge status={row.status === 'rejected' ? 'danger' : row.status === 'draft' ? 'neutral' : 'pending'} label={statusLabel(row.status, text)}/>;
  const source = (row: OfferProposal) => {
    const origin = originOf(row, known);
    if (origin.kind === 'partner') return <span>{text('Partner', 'Mshirika')}<small className="muted"> · {text('merchant app', 'programu ya mfanyabiashara')}{origin.request?.discount_code ? ` · ${origin.request.discount_code}` : ''}</small></span>;
    if (origin.kind === 'staff') return <span>{text('Ravu staff', 'Wafanyakazi wa Ravu')}<small className="muted"> · #{row.requested_by}</small></span>;
    return <span>{text('Not confirmed', 'Haijathibitishwa')}<small className="muted"> · {text('drafted by', 'imeandaliwa na')} #{row.requested_by}</small></span>;
  };
  // One table for every offer: Ravu drafts, offers the partner listed from the merchant app, and partner requests still waiting for staff.
  const drafted = new Set(rows.map(row => row.id));
  const tableRows: OfferRow[] = [
    ...rows.map(draft => ({ kind: 'draft' as const, draft })),
    ...[...listed, ...waiting].filter(request => !request.draft_id || !drafted.has(request.draft_id)).map(request => ({ kind: 'request' as const, request })),
  ];
  const partnerSource = (code?: string) => <span>{text('Partner', 'Mshirika')}<small className="muted"> · {text('merchant app', 'programu ya mfanyabiashara')}{code ? ` · ${code}` : ''}</small></span>;
  const requestStatus = (item: OfferRequest) => item.listed_offer
    ? <StatusBadge status={item.listed_offer.status === 'published' ? 'success' : 'neutral'} label={item.listed_offer.status === 'published' ? text('Listed', 'Imeorodheshwa') : item.listed_offer.status === 'paused' ? text('Paused', 'Imesitishwa') : item.listed_offer.status}/>
    : <StatusBadge status="pending" label={text('Waiting for staff', 'Inasubiri wafanyakazi')}/>;
  const requestAction = (item: OfferRequest) => {
    // Partner-listed offers are listing only: staff never publish them again.
    if (item.listed_offer) return <span className="muted">{text('Listed by the partner', 'Imeorodheshwa na mshirika')}</span>;
    if (!manage) return <span className="muted">{text('Waiting for staff', 'Inasubiri wafanyakazi')}</span>;
    return <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[
      { label: text('Turn into proposal…', 'Badilisha kuwa pendekezo…'), icon: 'edit', disabled: !!act || requests.isFetching, onClick: () => { setNotice(''); setAct({ item, kind: 'propose' }); } },
      { label: text('Decline…', 'Kataa…'), icon: 'ban', danger: true, disabled: !!act || requests.isFetching, onClick: () => { setNotice(''); setAct({ item, kind: 'decline' }); } },
    ]}/>;
  };
  const columns: ColumnDef<OfferRow>[] = [
    { id: 'offer', header: text('Offer', 'Ofa'), cell: ({ row: { original: row } }) => row.kind === 'draft'
      ? <Button kind="ghost" onClick={() => onOpen(row.draft.id)}>{title(row.draft.fields.title) || text('Untitled offer', 'Ofa isiyo na jina')} · #{row.draft.id}</Button>
      : <strong>{title(row.request.title) || text('Untitled offer', 'Ofa isiyo na jina')}</strong> },
    { id: 'source', header: text('Added by', 'Imeongezwa na'), cell: ({ row: { original: row } }) => row.kind === 'draft' ? source(row.draft) : partnerSource(row.request.discount_code) },
    { id: 'status', header: text('Status', 'Hali'), cell: ({ row: { original: row } }) => row.kind === 'draft' ? status(row.draft) : requestStatus(row.request) },
    { id: 'starts', header: text('Starts · EAT', 'Inaanza · EAT'), cell: ({ row: { original: row } }) => when(row.kind === 'draft' ? row.draft.fields.starts_at : row.request.starts_at) },
    { id: 'ends', header: text('Ends · EAT', 'Inaisha · EAT'), cell: ({ row: { original: row } }) => when(row.kind === 'draft' ? row.draft.fields.ends_at : row.request.ends_at) },
    { id: 'open', header: text('Actions', 'Hatua'), cell: ({ row: { original: row } }) => row.kind === 'draft'
      ? <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[row.draft.can_edit ? { label: text('Edit', 'Hariri'), icon: 'edit', onClick: () => onOpen(row.draft.id) } : { label: text('Open', 'Fungua'), icon: 'eye', onClick: () => onOpen(row.draft.id) }]}/>
      : requestAction(row.request) },
  ];
  const listing = text(' Partner requests that are not live yet, usually because the partner is not verified or the terms are incomplete, show as Waiting for staff: turn one into a proposal to finish it.', ' Maombi ya mshirika ambayo bado hayatumiki, kwa kawaida kwa sababu mshirika hajathibitishwa au masharti hayajakamilika, yanaonyeshwa kama Inasubiri wafanyakazi: yabadilishe kuwa pendekezo ili kuyakamilisha.');
  return <Panel title={text('Offers', 'Ofa')} description={(owner ? text('Added by tells Ravu entries apart from the partner\'s. Offers the partner published from the merchant app are listed as sent and staff do not publish them again. Offers Ravu staff draft follow the publishing procedure: as Super Administrator you publish them directly; every action is audited.', 'Imeongezwa na inatofautisha ofa za Ravu na za mshirika. Ofa ambazo mshirika alichapisha kutoka programu ya mfanyabiashara zinaorodheshwa kama zilivyotumwa na wafanyakazi hawazichapishi tena. Ofa zinazoandaliwa na wafanyakazi wa Ravu hufuata utaratibu wa uchapishaji: kama Msimamizi Mkuu unazichapisha moja kwa moja; kila hatua inarekodiwa.') : text('Added by tells Ravu entries apart from the partner\'s. Offers the partner published from the merchant app are listed as sent and staff do not publish them again. Offers Ravu staff draft are submitted as proposals and published after approval.', 'Imeongezwa na inatofautisha ofa za Ravu na za mshirika. Ofa ambazo mshirika alichapisha kutoka programu ya mfanyabiashara zinaorodheshwa kama zilivyotumwa na wafanyakazi hawazichapishi tena. Ofa zinazoandaliwa na wafanyakazi wa Ravu huwasilishwa kama mapendekezo na kuchapishwa baada ya kuidhinishwa.')) + listing}>
    {notice && <ActionToast message={notice}/>}
    {requests.isError && <p className="offer-caption" role="status">{text('Who published each offer could not be loaded. Reload to try again.', 'Imeshindikana kupakia aliyechapisha kila ofa. Pakia upya ujaribu tena.')}</p>}
    <DataTable rows={tableRows} columns={columns} scrollLabel={text('Partner offers table', 'Jedwali la ofa za mshirika')} filterable={false} externalPagination previousTimestamp={null}
      emptyMessage={canAdd ? text('No offers yet. Use Add offer to draft the first one.', 'Hakuna ofa bado. Tumia Ongeza ofa kuandaa ya kwanza.') : text('No offers yet.', 'Hakuna ofa bado.')}/>
    {act && <ProtectedOfferAction key={`${act.kind}:${act.item.id}:${act.item.version}`} title={actionTitle(act)} permission="marketplace.manage" contextKey={`offer-request:${act.kind}:${act.item.id}:${act.item.version}:${partner.version}`}
      version={act.item.version} currentVersion={current?.version ?? -1} valid={!!current && current.status === 'submitted' && !requests.isError} onCancel={() => setAct(null)} execute={execute}/>}
  </Panel>;
}
