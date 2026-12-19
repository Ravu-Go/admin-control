import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadMerchantAccounts, loadShops, type ConsoleShop, type MerchantAccount } from '../../api/partners';
import { StatusBadge } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { Pager } from '../administration/ListToolbar';
import { blockerLabel, eatDate, type Text } from './partner-copy';
import { RowActions } from '../../design/RowActions';

/**
 * A merchant who registers a shop in the app has no partner record until the shop's TIN and
 * business licence are verified and approved (the API creates and publishes the partner then).
 * Until that happens they are shown here as partners pending review, so onboarding is not empty
 * while registered merchants wait. Shops already linked to an onboarding partner are left out.
 */
export function useMerchantRegistrations() {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['shops', 'pending-registrations', page], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadShops({ page, status: 'pending' }, signal) });
  return { query, page, setPage };
}

function documents(shop: ConsoleShop, text: Text) {
  const missing = [!shop.tin && text('TIN', 'TIN'), !(shop.business_licence_number && shop.business_licence_document) && text('business licence', 'leseni ya biashara')].filter(Boolean);
  return missing.length
    ? <span className="muted">{text(`Missing: ${missing.join(', ')}`, `Haipo: ${missing.join(', ')}`)}</span>
    : <span>{text('TIN and licence on file · not yet verified', 'TIN na leseni zipo · bado hazijathibitishwa')}</span>;
}

export function MerchantRegistrationsTable({ rows, loading, page, last, onPage, perPage, pager, text }: {
  rows: ConsoleShop[]; loading: boolean; page: number; last: number; onPage: (page: number) => void; perPage?: number;
  pager: { previous: string; next: string; page: string; of: string }; text: Text;
}) {
  const columns: ColumnDef<ConsoleShop>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <span><strong>{row.original.name}</strong>
      <small className="muted"> · {text('Registered in the app', 'Imesajiliwa kwenye programu')}</small></span> },
    { id: 'category', header: text('Business type', 'Aina ya biashara'), cell: ({ row }) => row.original.business_category },
    { id: 'documents', header: text('Documents', 'Hati'), cell: ({ row }) => documents(row.original, text) },
    { id: 'added', header: text('Registered', 'Ilisajiliwa'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'stage', header: text('Stage', 'Hatua'), cell: () => <StatusBadge status="pending" label={text('Pending review', 'Inasubiri ukaguzi')}/> },
    { id: 'next', header: text('Next step', 'Hatua inayofuata'), cell: ({ row }) => row.original.approval_blockers[0]
      ? blockerLabel(row.original.approval_blockers[0], text) : text('Verify the TIN and business licence, then approve', 'Thibitisha TIN na leseni ya biashara, kisha uidhinishe') },
    { id: 'action', header: text('Actions', 'Hatua'), cell: ({ row }) => <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.name}
      primary={[{ label: text('Review documents', 'Kagua hati'), icon: 'doc', to: `/partners/shops/${encodeURIComponent(row.original.id)}` }]}/> },
  ];
  return <>
    <DataTable rows={rows} columns={columns} scrollLabel={text('Partners pending document review', 'Washirika wanaosubiri ukaguzi wa hati')}
      filterable={false} externalPagination pagination={perPage ? { page, per_page: perPage } : null} loading={loading} previousTimestamp={null}/>
    {last > 1 && <Pager page={page} last={last} onPage={onPage} labels={pager}/>}
  </>;
}

/**
 * Partners who created an account in the merchant app but have not registered a business yet. They have no
 * shop or partner record, so onboarding lists the account itself until a shop is registered.
 */
export function useMerchantAccounts() {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['merchant-accounts', page], placeholderData: keepPreviousData, retry: false,
    queryFn: ({ signal }) => loadMerchantAccounts(page, signal) });
  return { query, page, setPage };
}

export function MerchantAccountsTable({ rows, loading, page, last, onPage, perPage, pager, text }: {
  rows: MerchantAccount[]; loading: boolean; page: number; last: number; onPage: (page: number) => void; perPage?: number;
  pager: { previous: string; next: string; page: string; of: string }; text: Text;
}) {
  const columns: ColumnDef<MerchantAccount>[] = [
    { id: 'partner', header: text('Partner', 'Mshirika'), cell: ({ row }) => <span><strong>{row.original.display_name}</strong>
      <small className="muted"> · {text('Account only', 'Akaunti pekee')}</small></span> },
    { id: 'contact', header: text('Contact', 'Mawasiliano'), cell: ({ row }) => {
      const parts = [row.original.phone_masked, row.original.email_masked].filter(Boolean);
      return parts.length ? <span>{parts.join(' · ')}</span> : <span className="muted">{text('No contact yet', 'Bado hakuna mawasiliano')}</span>;
    } },
    { id: 'added', header: text('Signed up', 'Alijisajili'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'stage', header: text('Stage', 'Hatua'), cell: () => <StatusBadge status="neutral" label={text('Business not registered', 'Biashara haijasajiliwa')}/> },
    { id: 'next', header: text('Next step', 'Hatua inayofuata'), cell: () => text('Partner registers the business in the app', 'Mshirika asajili biashara kwenye programu') },
  ];
  return <>
    <DataTable rows={rows} columns={columns} scrollLabel={text('Partners with no business registered', 'Washirika ambao hawajasajili biashara')}
      filterable={false} externalPagination pagination={perPage ? { page, per_page: perPage } : null} loading={loading} previousTimestamp={null}/>
    {last > 1 && <Pager page={page} last={last} onPage={onPage} labels={pager}/>}
  </>;
}
