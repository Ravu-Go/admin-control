import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ledgerKeys, ledgerKinds, loadLedger, type LedgerEntry, type LedgerFilters } from '../../api/payments';
import { Button, KpiCard, Panel, StatusBadge } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { Select } from '../../design/Select';
import { RowActions } from '../../design/RowActions';
import { Pager } from '../administration/ListToolbar';
import { Failure, date, money, useCopy, useExpiry } from './PaymentsScreen';

type Text = (en: string, sw: string) => string;
type Kind = LedgerEntry['kind'];
const textKeys = ['q', 'account_id', 'from', 'to'] as const;

export function kindLabel(kind: Kind, text: Text) {
  const labels: Record<Kind, [string, string]> = { membership: ['Membership', 'Uanachama'], refund: ['Refund', 'Marejesho'], fare: ['Fare', 'Nauli'], driver_payout: ['Driver payout', 'Malipo ya dereva'],
    latra_levy: ['LATRA levy', 'Tozo ya LATRA'], carrier_fee: ['Carrier fee', 'Ada ya mtoa huduma'], reward: ['Reward', 'Zawadi'], reversal: ['Reversal', 'Ubatilishaji'] };
  const [en, sw] = labels[kind]; return text(en, sw);
}
function beneficiary(value: string, text: Text) { return value === 'ravu' ? 'RAVU' : value === 'member' ? text('Member', 'Mwanachama') : value === 'driver' ? text('Driver', 'Dereva') : value; }
/** Credits read as money in, debits as money out, with an explicit sign so the column never relies on colour alone. */
function signed(entry: LedgerEntry, locale: string) { return `${entry.direction === 'debit' ? '−' : '+'}${money(entry.amount.amount_minor, locale, '')}`; }

/** A11 ledger lines: every append-only line on permitted payments, newest first. Filters live in the URL. */
export function LedgerLines() {
  const { text, locale } = useCopy(); const [params, setParams] = useSearchParams();
  const selection: LedgerFilters = {};
  const kind = params.get('kind'); if (ledgerKinds.includes(kind as Kind)) selection.kind = kind as Kind;
  const direction = params.get('direction'); if (direction === 'debit' || direction === 'credit') selection.direction = direction;
  for (const key of [...textKeys, 'area_code'] as const) { const value = params.get(key); if (value) selection[key] = value; }
  const page = /^[1-9]\d{0,5}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1;
  const result = useQuery({ queryKey: ledgerKeys.list(selection, page), queryFn: ({ signal }) => loadLedger(selection, page, signal), retry: false, refetchInterval: 30_000 }); useExpiry(result.error);
  const change = (key: string, value: string) => setParams(old => { const next = new URLSearchParams(old); if (value) next.set(key, value); else next.delete(key); if (key !== 'page') next.delete('page'); return next; });
  const filtered = Object.keys(selection).length > 0;
  const [showFilters, setShowFilters] = useState(() => [...textKeys, 'area_code'].some(key => params.has(key)));
  const columns: ColumnDef<LedgerEntry>[] = [
    { header: text('Posted', 'Imerekodiwa'), id: 'occurred_at', cell: ({ row }) => <><strong>{date(row.original.occurred_at, locale)}</strong><span className="payment-secondary">{text('Line', 'Mstari')} #{row.original.id}{row.original.actor_id ? ` · ${text('staff', 'mtumishi')} #${row.original.actor_id}` : ` · ${text('provider callback', 'taarifa ya mtoa huduma')}`}</span></> },
    { header: text('Payment / account', 'Malipo / akaunti'), id: 'payment', cell: ({ row }) => <><strong>{row.original.payment_reference}</strong><span className="payment-secondary">{row.original.account.display_name} · #{row.original.account.id}{row.original.area_code ? ` · ${row.original.area_code}` : ''}</span></> },
    { header: text('Entry', 'Kipengele'), id: 'kind', cell: ({ row }) => <><StatusBadge status={row.original.direction === 'credit' ? 'success' : 'pending'} label={kindLabel(row.original.kind, text)}/><span className="payment-secondary">{row.original.direction === 'credit' ? text('Credit to', 'Mkopo kwa') : text('Debit to', 'Malipo kwa')} {beneficiary(row.original.beneficiary, text)}{row.original.reverses_entry_id ? ` · ${text('reverses line', 'inabatilisha mstari')} #${row.original.reverses_entry_id}` : ''}</span></> },
    { header: text('Amount', 'Kiasi'), id: 'amount', cell: ({ row }) => <span className={`payments-money ledger-${row.original.direction}`}>{signed(row.original, locale)}</span> },
    { header: text('Actions', 'Hatua'), id: 'action', cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} primary={[{ icon: 'eye', to: `/payments/${row.original.payment_id}`, label: text('Open payment', 'Fungua malipo') }]}/> },
  ];
  return <>
    <div className="payments-toolbar"><div className="payments-filters">
      <label>{text('Entry type', 'Aina ya kipengele')}<Select density="compact" value={selection.kind ?? ''} onChange={event => change('kind', event.target.value)}><option value="">{text('All entry types', 'Aina zote')}</option>{ledgerKinds.map(value => <option key={value} value={value}>{kindLabel(value, text)}</option>)}</Select></label>
      <label>{text('Direction', 'Mwelekeo')}<Select density="compact" value={selection.direction ?? ''} onChange={event => change('direction', event.target.value)}><option value="">{text('Credits and debits', 'Mikopo na malipo')}</option><option value="credit">{text('Credits only', 'Mikopo pekee')}</option><option value="debit">{text('Debits only', 'Malipo pekee')}</option></Select></label>
    </div><div className="payments-actions"><Button kind="secondary" aria-expanded={showFilters} onClick={() => setShowFilters(value => !value)}>{text('More filters', 'Vichujio zaidi')}</Button>{filtered && <Button type="button" kind="secondary" onClick={() => setParams(() => new URLSearchParams({ tab: 'ledger' }))}>{text('Clear filters', 'Futa vichujio')}</Button>}</div></div>
    {showFilters && <form className="payments-filters" aria-label={text('Ledger filters', 'Vichujio vya leja')} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); setParams(old => { const next = new URLSearchParams(old); for (const key of textKeys) { const value = String(form.get(key) ?? '').trim(); if (value) next.set(key, value); else next.delete(key); } next.delete('page'); return next; }); }}>
      <label>{text('Area', 'Eneo')}<Select density="compact" value={selection.area_code ?? ''} onChange={event => change('area_code', event.target.value)}><option value="">{text('All permitted areas', 'Maeneo yote yenye ruhusa')}</option>{selection.area_code && !result.data?.meta.areas.includes(selection.area_code) && <option>{selection.area_code}</option>}{result.data?.meta.areas.map(area => <option key={area}>{area}</option>)}</Select></label>
      <label>{text('Exact payment reference', 'Kumbukumbu kamili ya malipo')}<input key={selection.q ?? 'q'} name="q" defaultValue={selection.q} maxLength={128} pattern="[A-Za-z][A-Za-z0-9_.:\-]{2,127}"/></label>
      <label>{text('Account ID', 'Namba ya akaunti')}<input key={selection.account_id ?? 'account'} name="account_id" defaultValue={selection.account_id} inputMode="numeric" pattern="[0-9]{1,18}" maxLength={18}/></label>
      <label>{text('Posted from (EAT)', 'Kuanzia (EAT)')}<input key={selection.from ?? 'from'} type="date" name="from" defaultValue={selection.from} required={!!selection.to}/></label>
      <label>{text('Posted to (EAT)', 'Hadi (EAT)')}<input key={selection.to ?? 'to'} type="date" name="to" defaultValue={selection.to} required={!!selection.from}/></label>
      <Button type="submit" kind="secondary">{text('Apply filters', 'Tumia vichujio')}</Button>
    </form>}
    {result.isPending ? <LoadingState previousTimestamp={null}/> : result.isError ? <Failure retry={() => void result.refetch()}/> : <>
      <div className="payments-metrics">
        <KpiCard icon="wallet" tone="green" label={text('Credits', 'Mikopo')} value={money(result.data.meta.totals.credit_minor, locale, '')} context={text('Money recorded in', 'Fedha zilizoingia')} detail={text('Settled memberships posted to RAVU', 'Uanachama uliolipwa na kurekodiwa kwa RAVU')}/>
        <KpiCard icon="restore" tone={result.data.meta.totals.debit_minor ? 'amber' : undefined} label={text('Debits', 'Malipo yaliyotoka')} value={money(result.data.meta.totals.debit_minor, locale, '')} context={text('Money recorded out', 'Fedha zilizotoka')} detail={text('Refunds paid back to members', 'Marejesho yaliyolipwa kwa wanachama')}/>
        <KpiCard icon="chart" label={text('Net', 'Salio')} value={money(result.data.meta.totals.net_minor, locale, '')} context={text(`${result.data.meta.totals.entry_count} lines`, `Mistari ${result.data.meta.totals.entry_count}`)} detail={filtered ? text('Credits minus debits for these filters', 'Mikopo toa malipo kwa vichujio hivi') : text('Credits minus debits, all permitted payments', 'Mikopo toa malipo, malipo yote yenye ruhusa')}/>
      </div>
      <Panel title={text('Ledger lines', 'Mistari ya leja')} className="payments-ledger"><DataTable rows={result.data.data} columns={columns.map(column => ({ ...column, enableSorting: false }))} filterable={false} externalPagination pagination={result.data.meta.pagination} loading={result.isFetching} previousTimestamp={null} emptyMessage={text('No ledger lines match these filters.', 'Hakuna mistari ya leja inayolingana na vichujio hivi.')} scrollLabel={text('Ledger lines table', 'Jedwali la mistari ya leja')}/><Pager page={page} last={result.data.meta.pagination.last_page} onPage={value => change('page', String(value))} labels={{ previous: text('Previous', 'Iliyotangulia'), next: text('Next', 'Inayofuata'), page: text('Page', 'Ukurasa'), of: text('of', 'kati ya') }}/><p className="payments-caption">{text('Lines are append-only: a correction is a new reversing line, never an edit. Read-only view; export from Transactions.', 'Mistari haibadilishwi: marekebisho ni mstari mpya wa kubatilisha. Mwonekano wa kusoma tu; hamisha kutoka Miamala.')}</p></Panel>
    </>}
  </>;
}
