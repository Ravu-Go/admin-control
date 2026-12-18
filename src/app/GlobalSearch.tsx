import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { loadAccount } from '../api/accounts';
import { loadOffers, loadPartners, loadShops } from '../api/partners';
import { loadPayment, loadPayments } from '../api/payments';
import { loadReferral } from '../api/referrals';
import { looksLikeName, looksLikePhone, searchMembers, type MemberSearchHit } from '../api/search';
import { loadSosDetail } from '../api/sos';
import { StaffAuthError } from '../api/staff-auth';
import { loadTrip } from '../api/trips';
import { loadCase } from '../api/verification';
import { Icon } from '../design/Icon';
import { navigation } from './navigation';
import { canOpenRoute } from './permissions';
import { useStaffSession } from './StaffSession';

type Group = 'pages' | 'members' | 'records' | 'partners' | 'offers' | 'payments';
export type SearchHit = { key: string; group: Group; label: string; detail?: string | undefined; to: string };
type Text = (en: string, sw: string) => string;

const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();
const RECORD_ID = /^\d{1,18}$/;
const PAYMENT_REFERENCE = /^[A-Za-z][A-Za-z0-9_.:-]{2,127}$/;
const LIMIT = 5;

/** Server labels are masked English; keep the masked values and say the kind in the staff member's language. */
function memberHit(hit: MemberSearchHit, text: Text): SearchHit {
  const parts = hit.masked_label.split(' · ');
  const group: Group = hit.type === 'account' ? 'members' : hit.type === 'payment' ? 'payments' : 'records';
  const key = `${hit.type === 'case' ? 'verification' : hit.type}-${hit.id}`;
  if (hit.type === 'account') {
    const kind = parts[1] === 'driver' ? text('Driver', 'Dereva') : text('Client', 'Mteja');
    return { key, group, label: parts[0] ?? hit.masked_label, detail: [kind, parts[2]].filter(Boolean).join(' · '), to: hit.route };
  }
  const name = hit.type === 'trip' ? text('Trip', 'Safari') : hit.type === 'payment' ? text('Payment', 'Malipo') : text('Verification case', 'Kesi ya uthibitisho');
  return { key, group, label: `${name} #${hit.id}`, detail: parts.slice(1).join(' · ') || undefined, to: hit.route };
}

/** Not found, not allowed or not valid for this record type: the probe simply has no result. */
const quiet = (error: unknown) => error instanceof StaffAuthError && [403, 404, 422].includes(error.status);

/**
 * Looks the query up through the same scoped endpoints the screens use, so a result only appears when the
 * staff member could open it anyway. Each probe runs only when its route is permitted; a missing or
 * out-of-scope record is skipped silently. Nothing here writes or is audited.
 */
export async function searchConsole(query: string, permissions: readonly string[], text: Text, signal?: AbortSignal): Promise<SearchHit[]> {
  const q = query.trim();
  const allowed = (route: string) => canOpenRoute(permissions as Parameters<typeof canOpenRoute>[0], route);
  const probes: Promise<SearchHit[]>[] = [];
  if (RECORD_ID.test(q)) {
    const record = (route: string, find: () => Promise<Omit<SearchHit, 'key' | 'group'>>) => {
      if (allowed(route)) probes.push(find().then(hit => [{ ...hit, key: `${route}/${q}`, group: 'records' as const }]));
    };
    record('/accounts', async () => { const account = await loadAccount(q, signal); return { label: `${text('Account', 'Akaunti')} #${account.id} · ${account.display_name}`, detail: account.kind, to: `/accounts/${account.id}` }; });
    record('/trips', async () => { const { data } = await loadTrip(q, signal); return { label: `${text('Trip', 'Safari')} #${data.id}`, detail: data.status.replace(/_/g, ' '), to: `/trips/${data.id}` }; });
    record('/sos', async () => { const { data } = await loadSosDetail(q, signal); return { label: `${text('SOS incident', 'Tukio la SOS')} #${data.id} · ${data.person.display_name}`, detail: data.status, to: `/sos/${data.id}` }; });
    record('/payments', async () => { const payment = await loadPayment(q, signal); return { label: `${text('Payment', 'Malipo')} #${payment.id} · ${payment.reference}`, detail: payment.status, to: `/payments/${payment.id}` }; });
    record('/verification', async () => { const item = await loadCase(q, signal); return { label: `${text('Verification case', 'Kesi ya uthibitisho')} #${item.id} · ${item.display_name}`, detail: item.status.replace(/_/g, ' '), to: `/verification/${item.id}` }; });
    record('/referrals', async () => { const { data } = await loadReferral(q, signal); return { label: `${text('Referral', 'Rufaa')} #${data.id} · ${data.reference}`, to: `/referrals/${data.id}` }; });
  } else if (q.length >= 2) {
    if (allowed('/accounts') && (looksLikePhone(q) || looksLikeName(q))) {
      probes.push(searchMembers(q, signal).then(found => found.map(hit => memberHit(hit, text))));
    }
    if (allowed('/partners')) {
      probes.push(loadPartners({ page: 1, q }, signal).then(page => page.data.slice(0, LIMIT).map(partner => ({ key: `partner-${partner.id}`, group: 'partners' as const,
        label: partner.name, detail: [text('Partner', 'Mshirika'), partner.category].filter(Boolean).join(' · '), to: `/partners/${partner.id}` }))));
      probes.push(loadShops({ page: 1, q }, signal).then(page => page.data.slice(0, LIMIT).map(shop => ({ key: `shop-${shop.id}`, group: 'partners' as const,
        label: shop.name, detail: [text('Merchant shop', 'Duka'), shop.business_category].filter(Boolean).join(' · '), to: `/partners/shops/${shop.id}` }))));
      probes.push(loadOffers({ page: 1, q }, signal).then(page => page.data.slice(0, LIMIT).map(offer => ({ key: `offer-${offer.id}`, group: 'offers' as const,
        label: text(offer.title.en, offer.title.sw), detail: offer.partner_name, to: `/partners/${offer.partner_id}` }))));
    }
    if (allowed('/payments') && PAYMENT_REFERENCE.test(q)) {
      probes.push(loadPayments({ view: 'all', q }, 1, signal).then(page => page.data.slice(0, LIMIT).map(payment => ({ key: `payment-${payment.id}`, group: 'payments' as const,
        label: `${text('Payment', 'Malipo')} #${payment.id} · ${payment.reference}`, detail: payment.status, to: `/payments/${payment.id}` }))));
    }
  }
  const settled = await Promise.allSettled(probes);
  const failures = settled.flatMap(result => result.status === 'rejected' ? [result.reason as unknown] : []);
  // An expired session ends the session; any other unexpected failure is reported only if nothing could be searched.
  const expired = failures.find(error => error instanceof StaffAuthError && [401, 419].includes(error.status));
  if (expired) throw expired;
  // A payment can come back from both the member search and the reference search: show it once.
  const seen = new Set<string>();
  const hits = settled.flatMap(result => result.status === 'fulfilled' ? result.value : []).filter(hit => !seen.has(hit.key) && !!seen.add(hit.key));
  if (!hits.length && failures.some(error => !quiet(error))) throw failures.find(error => !quiet(error));
  return hits;
}

function useSettled(value: string, delay = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value.trim()), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

/** The top-bar search: pages by name, members by name or full phone, records by ID, partners, shops and offers by name, payments by reference. */
export function GlobalSearch({ inputRef }: { inputRef: React.RefObject<HTMLInputElement> }) {
  const { t, i18n } = useTranslation();
  const text: Text = (en, sw) => i18n.language.startsWith('sw') ? sw : en;
  const { session, clear } = useStaffSession();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const settled = useSettled(query);
  const permissions = session?.permissions ?? [];
  const typed = query.trim();
  const remote = useQuery({ queryKey: ['global-search', settled, permissions.join(','), i18n.language], enabled: settled.length > 0 && (RECORD_ID.test(settled) || settled.length >= 2),
    queryFn: ({ signal }) => searchConsole(settled, permissions, text, signal), retry: false, staleTime: 30_000 });
  useEffect(() => { if (remote.error instanceof StaffAuthError && [401, 419].includes(remote.error.status)) clear(); }, [remote.error, clear]);
  const pages: SearchHit[] = typed && !RECORD_ID.test(typed) ? navigation.flatMap(({ items }): readonly (readonly [string, string, ...unknown[]])[] => items)
    .filter(([key, href]) => canOpenRoute(permissions, href) && fold(t(key)).includes(fold(typed)))
    .map(([key, href]) => ({ key: `page-${href}`, group: 'pages' as const, label: t(key), to: href })) : [];
  // Remote results are only shown for the text they were fetched for.
  const current = settled === typed ? remote.data ?? [] : [];
  const hits = [...pages, ...current];
  const searching = typed.length > 0 && (settled !== typed || remote.isFetching) && (RECORD_ID.test(typed) || typed.length >= 2);
  const index = hits.length ? Math.min(active, hits.length - 1) : -1;
  const shown = open && typed.length > 0;
  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    setOpen(false); setQuery(''); setActive(0); inputRef.current?.blur();
    navigate(hit.to);
  };
  const groups: [Group, string][] = [['pages', text('Pages', 'Kurasa')], ['members', text('Members', 'Wanachama')], ['records', text('Records', 'Rekodi')], ['partners', text('Partners and shops', 'Washirika na maduka')],
    ['offers', text('Offers', 'Ofa')], ['payments', text('Payments', 'Malipo')]];
  const optionId = (position: number) => `${listId}-option-${position}`;
  return <div className="global-search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <Icon name="search" size={18}/>
    <input ref={inputRef} type="text" role="combobox" value={query} placeholder={t('search')} aria-label={t('searchLabel')} autoComplete="off" spellCheck={false}
      aria-expanded={shown} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={shown && index >= 0 ? optionId(index) : undefined}
      onFocus={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' && hits.length) { event.preventDefault(); setOpen(true); setActive((index + 1) % hits.length); }
        else if (event.key === 'ArrowUp' && hits.length) { event.preventDefault(); setActive((index - 1 + hits.length) % hits.length); }
        else if (event.key === 'Enter' && shown && index >= 0) { event.preventDefault(); go(hits[index]); }
        else if (event.key === 'Escape') { if (query) { event.preventDefault(); setQuery(''); } else inputRef.current?.blur(); setOpen(false); }
      }}/>
    {query ? <button type="button" className="global-search-clear" aria-label={text('Clear search', 'Futa utafutaji')} onClick={() => { setQuery(''); inputRef.current?.focus(); }}><Icon name="close" size={16}/></button> : <kbd>/</kbd>}
    <div className="search-results" hidden={!shown}>
      <ul id={listId} role="listbox" aria-label={text('Search results', 'Matokeo ya utafutaji')}>
        {groups.map(([group, title]) => {
          const members = hits.map((hit, position) => ({ hit, position })).filter(({ hit }) => hit.group === group);
          return members.length ? <li key={group} role="presentation"><span className="search-group" aria-hidden="true">{title}</span>
            <ul role="group" aria-label={title}>{members.map(({ hit, position }) => <li key={hit.key} id={optionId(position)} role="option" aria-selected={position === index}
              className="search-hit" onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(position)} onClick={() => go(hit)}>
              <span className="search-hit-label">{hit.label}</span>{hit.detail && <small>{hit.detail}</small>}</li>)}</ul></li> : null;
        })}
      </ul>
      <p className="search-status" role="status">{searching ? text('Searching…', 'Inatafuta…')
        : remote.isError && !hits.length ? text('Search is unavailable right now. Try again shortly.', 'Utafutaji haupatikani sasa. Jaribu tena baadaye.')
        : !hits.length ? (typed.length < 2 && !RECORD_ID.test(typed) ? text('Keep typing to search.', 'Endelea kuandika ili kutafuta.') : text(`Nothing found for “${typed}”.`, `Hakuna kilichopatikana kwa “${typed}”.`))
        : text(`${hits.length} results`, `Matokeo ${hits.length}`)}</p>
      <p className="search-hint">{text('Search a page, a member’s name or full phone number, a record ID, a partner, shop or offer name, or a payment reference. ↑↓ to move, Enter to open.', 'Tafuta ukurasa, jina au namba kamili ya simu ya mwanachama, namba ya rekodi, jina la mshirika, duka au ofa, au kumbukumbu ya malipo. ↑↓ kusogea, Enter kufungua.')}</p>
    </div>
  </div>;
}
