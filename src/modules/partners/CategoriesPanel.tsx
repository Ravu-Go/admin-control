import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadPartnerCategories, type PartnerCategory } from '../../api/partners';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { ListToolbar } from '../administration/ListToolbar';
import { AddCategoryDialog } from './AddCategoryDialog';
import { eatDate, useCopy, useExpiry } from './partner-copy';
import { Failure } from './PartnersScreen';

const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();

/** The managed list of partner categories, with the audited Add category form for staff who manage partners. */
export function CategoriesPanel() {
  const { text } = useCopy();
  const { session } = useStaffSession();
  const canManage = !!session?.permissions.includes('marketplace.manage');
  const result = useQuery({ queryKey: ['partner-categories'], queryFn: ({ signal }) => loadPartnerCategories(signal), retry: false });
  useExpiry(result.error);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<PartnerCategory | null>(null);
  // The list is small and unpaged, so search runs here: English or Swahili name, ignoring case and accents.
  const rows = useMemo(() => {
    const search = fold(query);
    return (result.data ?? []).filter(category => !search || fold(category.name).includes(search) || fold(category.name_sw ?? '').includes(search));
  }, [result.data, query]);
  const columns: ColumnDef<PartnerCategory>[] = [
    { id: 'name', header: text('Name · English', 'Jina · Kiingereza'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'name_sw', header: text('Name · Swahili', 'Jina · Kiswahili'), cell: ({ row }) => row.original.name_sw
      ? <span lang="sw">{row.original.name_sw}</span> : <span className="muted">{text('Not translated', 'Haijatafsiriwa')}</span> },
    { id: 'added', header: text('Added', 'Imeongezwa'), cell: ({ row }) => eatDate(row.original.created_at) },
  ];
  if (result.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const total = result.data.length;
  const count = query.trim() ? text(`${rows.length} of ${total} categories`, `Aina ${rows.length} kati ya ${total}`) : text(`${total} categories`, `Aina ${total}`);
  return <Panel title={text('Partner categories', 'Aina za washirika')}
    info={<><p>{text('Categories group partners in the directory and in the partner form. Each has an English and a Swahili name.', 'Aina huwapanga washirika kwenye orodha na kwenye fomu ya mshirika. Kila moja ina jina la Kiingereza na la Kiswahili.')}</p>
      <p>{text('Adding a category is audited and needs a reason. Categories cannot be renamed or removed here yet.', 'Kuongeza aina hukaguliwa na huhitaji sababu. Aina haziwezi kubadilishwa jina wala kuondolewa hapa kwa sasa.')}</p></>}>
    <ListToolbar count={count}
      search={{ label: text('Search categories', 'Tafuta aina'), value: query, onChange: setQuery, placeholder: text('English or Swahili name', 'Jina la Kiingereza au Kiswahili'), clearLabel: text('Clear search', 'Futa utafutaji') }}
      action={canManage ? <Button onClick={() => { setAdded(null); setAdding(true); }}>{text('Add category', 'Ongeza aina')}</Button> : undefined}/>
    {added && <p role="status" className="category-added">{text(`“${added.name}” was added.`, `“${added.name_sw ?? added.name}” imeongezwa.`)}</p>}
    {total === 0
      ? <div className="category-empty"><p>{text('No partner categories yet. Partners need a category before they can be listed.', 'Bado hakuna aina za washirika. Washirika wanahitaji aina kabla ya kuorodheshwa.')}</p>
        {canManage && <Button kind="secondary" onClick={() => setAdding(true)}>{text('Add the first category', 'Ongeza aina ya kwanza')}</Button>}</div>
      : <DataTable rows={rows} columns={columns} filterable={false} externalPagination previousTimestamp={null} loading={result.isFetching}
        emptyMessage={text(`No category matches “${query.trim()}”.`, `Hakuna aina inayolingana na “${query.trim()}”.`)}/>}
    {adding && <AddCategoryDialog initialName={query.trim() && !rows.length ? query.trim() : ''} onCancel={() => setAdding(false)}
      onAdded={category => { setAdding(false); setQuery(''); setAdded(category); }}/>}
  </Panel>;
}
