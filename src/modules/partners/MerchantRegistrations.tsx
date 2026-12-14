import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadShops, type ConsoleShop } from '../../api/partners';
import { StatusBadge } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { Pager } from '../administration/ListToolbar';
import { blockerLabel, eatDate, type Text } from './partner-copy';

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
    { id: 'category', header: text('Category', 'Aina'), cell: ({ row }) => row.original.business_category },
    { id: 'documents', header: text('Documents', 'Hati'), cell: ({ row }) => documents(row.original, text) },
    { id: 'added', header: text('Registered', 'Ilisajiliwa'), cell: ({ row }) => eatDate(row.original.created_at) },
    { id: 'stage', header: text('Stage', 'Hatua'), cell: () => <StatusBadge status="pending" label={text('Pending review', 'Inasubiri ukaguzi')}/> },
    { id: 'next', header: text('Next step', 'Hatua inayofuata'), cell: ({ row }) => row.original.approval_blockers[0]
      ? blockerLabel(row.original.approval_blockers[0], text) : text('Verify the TIN and business licence, then approve', 'Thibitisha TIN na leseni ya biashara, kisha uidhinishe') },
    { id: 'action', header: text('Action', 'Hatua'), cell: ({ row }) => <Link to={`/partners/shops/${encodeURIComponent(row.original.id)}`}
      aria-label={`${text('Review documents', 'Kagua hati')} ${row.original.name}`}>{text('Review documents', 'Kagua hati')}</Link> },
  ];
  return <>
    <DataTable rows={rows} columns={columns} scrollLabel={text('Partners pending document review', 'Washirika wanaosubiri ukaguzi wa hati')}
      filterable={false} externalPagination pagination={perPage ? { page, per_page: perPage } : null} loading={loading} previousTimestamp={null}/>
    {last > 1 && <Pager page={page} last={last} onPage={onPage} labels={pager}/>}
  </>;
}
