import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { loadBusinessTypes, loadPartnerCategories, type BusinessType, type PartnerCategory } from '../../api/partners';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
import { DataTable } from '../../design/DataTable';
import { LoadingState } from '../../design/States';
import { ListToolbar } from '../administration/ListToolbar';
import { AddCategoryDialog } from './AddCategoryDialog';
import { AddBusinessTypeDialog, ChangeBusinessTypeDialog } from './BusinessTypeDialogs';
import { DeleteTaxonomyDialog, type TaxonomyDeletion } from './DeleteTaxonomyDialog';
import { eatDate, useCopy, useExpiry } from './partner-copy';
import { Failure } from './PartnersScreen';
import { RowActions } from '../../design/RowActions';

const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();
const ALL = 'all';
const UNLINKED = 'unlinked';

/**
 * Business types and the partner categories under them (e.g. Health & Welfare > Pharmacies), with the audited
 * Add business type, Add category and Change business type forms for staff who manage partners. Deleting a category
 * (row menu) or an empty business type (shown when the filter picks it) needs a reason and fresh step-up proof.
 */
export function CategoriesPanel() {
  const { text, sw } = useCopy();
  const { session } = useStaffSession();
  const canManage = !!session?.permissions.includes('marketplace.manage');
  const result = useQuery({ queryKey: ['partner-categories'], queryFn: ({ signal }) => loadPartnerCategories(signal), retry: false });
  const typesResult = useQuery({ queryKey: ['business-types'], queryFn: ({ signal }) => loadBusinessTypes(signal), retry: false });
  useExpiry(result.error ?? typesResult.error);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [adding, setAdding] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const [changing, setChanging] = useState<PartnerCategory | null>(null);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<TaxonomyDeletion | null>(null);
  const [failure, setFailure] = useState('');
  const startDelete = (target: TaxonomyDeletion) => { setNotice(''); setFailure(''); setDeleting(target); };
  const types = useMemo(() => typesResult.data ?? [], [typesResult.data]);
  const byId = useMemo(() => new Map(types.map(type => [type.id, type])), [types]);
  const typeName = (type: BusinessType | undefined) => type ? (sw ? type.name_sw : type.name) : '';
  const benefitsOf = (type: BusinessType) => (sw ? type.benefits_sw ?? type.benefits : type.benefits) ?? '';
  const categories = useMemo(() => result.data ?? [], [result.data]);
  // The lists are small and unpaged, so search and the business type filter run here. Rows sort by business type, then name.
  const rows = useMemo(() => {
    const search = fold(query);
    const typeOf = (category: PartnerCategory) => category.business_type_id ? byId.get(category.business_type_id) : undefined;
    return categories
      .filter(category => typeFilter === ALL || (typeFilter === UNLINKED ? !typeOf(category) : category.business_type_id === typeFilter))
      .filter(category => !search || [category.name, category.name_sw ?? '', typeOf(category)?.name ?? '', typeOf(category)?.name_sw ?? ''].some(part => fold(part).includes(search)))
      .sort((a, b) => {
        const left = typeOf(a)?.name, right = typeOf(b)?.name;
        if (left !== right) return !left ? 1 : !right ? -1 : left.localeCompare(right);
        return a.name.localeCompare(b.name);
      });
  }, [categories, byId, query, typeFilter]);
  const countFor = (typeId: string) => categories.filter(category => typeId === UNLINKED ? !(category.business_type_id && byId.has(category.business_type_id)) : category.business_type_id === typeId).length;
  const unlinked = typesResult.isSuccess ? countFor(UNLINKED) : 0;
  const filterOptions = [{ id: ALL, label: text(`All · ${categories.length}`, `Zote · ${categories.length}`) },
    ...types.map(type => ({ id: type.id, label: `${typeName(type)} · ${countFor(type.id)}` })),
    ...(unlinked ? [{ id: UNLINKED, label: text(`No category · ${unlinked}`, `Bila kundi · ${unlinked}`) }] : [])];
  const columns: ColumnDef<PartnerCategory>[] = [
    { id: 'type', header: text('Category', 'Kundi'), cell: ({ row }) => {
      const type = row.original.business_type_id ? byId.get(row.original.business_type_id) : undefined;
      return type ? <span className="category-type"><strong>{typeName(type)}</strong><small lang={sw ? 'en' : 'sw'}>{sw ? type.name : type.name_sw}</small></span>
        : <span className="category-unlinked">{text('Not linked yet', 'Bado haijaunganishwa')}</span>;
    } },
    { id: 'name', header: text('Business type · English', 'Aina ya biashara · Kiingereza'), cell: ({ row }) => <strong>{row.original.name}</strong> },
    { id: 'name_sw', header: text('Business type · Swahili', 'Aina ya biashara · Kiswahili'), cell: ({ row }) => row.original.name_sw
      ? <span lang="sw">{row.original.name_sw}</span> : <span className="muted">{text('Not translated', 'Haijatafsiriwa')}</span> },
    { id: 'added', header: text('Added', 'Imeongezwa'), cell: ({ row }) => eatDate(row.original.created_at) },
    ...(canManage ? [{ id: 'actions', header: () => <span className="sr-only">{text('Actions', 'Vitendo')}</span>, cell: ({ row }) =>
      <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.name} primary={types.length ? [row.original.business_type_id && byId.has(row.original.business_type_id)
        ? { label: text('Change category', 'Badilisha kundi'), icon: 'edit', onClick: () => { setNotice(''); setChanging(row.original); } }
        : { label: text('Set category', 'Weka kundi'), icon: 'link', onClick: () => { setNotice(''); setChanging(row.original); } }] : []}
        more={[{ label: text('Delete business type…', 'Futa aina ya biashara…'), icon: 'trash', danger: true,
          onClick: () => startDelete({ kind: 'category', id: row.original.id, name: row.original.name, version: row.original.version }) }]}/> } satisfies ColumnDef<PartnerCategory>] : []),
  ];
  if (result.isPending || typesResult.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  if (typesResult.isError) return <Failure error={typesResult.error} retry={() => void typesResult.refetch()}/>;
  const total = categories.length;
  const narrowed = query.trim() || typeFilter !== ALL;
  const count = narrowed ? text(`${rows.length} of ${total} business types`, `Aina ${rows.length} kati ya ${total} za biashara`) : text(`${total} business types`, `Aina ${total} za biashara`);
  const filteredType = byId.get(typeFilter);
  return <Panel title={text('Categories and business types', 'Makundi na aina za biashara')}
    info={<><p>{text('Every business type sits under one category, for example Pharmacies under Health & Welfare. Categories are the sections riders see in the app. Each has an English and a Swahili name and can list what members get; choose a category in the filter to see its benefits.', 'Kila aina ya biashara iko chini ya kundi moja, kwa mfano Maduka ya dawa chini ya Afya na ustawi. Makundi ni sehemu ambazo madereva huziona kwenye programu. Kila moja lina jina la Kiingereza na la Kiswahili na linaweza kuonyesha manufaa kwa wanachama; chagua kundi kwenye kichujio kuona manufaa yake.')}</p>
      <p>{text('Adding, moving or deleting a category or business type is audited and needs a reason. Deleting also asks you to confirm your identity. Names cannot be changed here yet.', 'Kuongeza, kuhamisha au kufuta kundi au aina ya biashara hukaguliwa na huhitaji sababu. Kufuta pia kunakuomba uthibitishe utambulisho wako. Majina hayawezi kubadilishwa hapa kwa sasa.')}</p>
      <p>{text('A business type can be deleted only when no partner uses it, and a category only when no business type is under it. To delete a category, choose it in the filter.', 'Aina ya biashara inaweza kufutwa tu ikiwa hakuna mshirika anayeitumia, na kundi tu ikiwa hakuna aina ya biashara chini yake. Ili kufuta kundi, lichague kwenye kichujio.')}</p></>}>
    <ListToolbar count={count}
      search={{ label: text('Search business types', 'Tafuta aina za biashara'), value: query, onChange: setQuery, placeholder: text('Business type or category', 'Aina ya biashara au kundi'), clearLabel: text('Clear search', 'Futa utafutaji') }}
      action={canManage ? <>
        <Button kind="secondary" onClick={() => { setNotice(''); setAddingType(true); }}>{text('Add category', 'Ongeza kundi')}</Button>
        <Button onClick={() => { setNotice(''); setAdding(true); }}>{text('Add business type', 'Ongeza aina ya biashara')}</Button></> : undefined}/>
    <ListToolbar filter={{ label: text('Category', 'Kundi'), value: typeFilter, onChange: setTypeFilter, options: filterOptions }}/>
    {filteredType && (benefitsOf(filteredType) || canManage) && <div className="category-type-bar">
      {benefitsOf(filteredType) && <p className="category-benefits"><strong>{text('Member benefits', 'Manufaa kwa wanachama')}</strong> {benefitsOf(filteredType)}</p>}
      {!canManage ? null : countFor(filteredType.id) === 0
        ? <Button kind="ghost" className="category-type-delete" onClick={() => startDelete({ kind: 'type', id: filteredType.id, name: typeName(filteredType), version: filteredType.version })}>
          {text('Delete category…', 'Futa kundi…')}</Button>
        : <p className="category-type-hint">{text(`To delete ${typeName(filteredType)}, move or delete its business types first.`, `Ili kufuta ${typeName(filteredType)}, hamisha au futa aina zake za biashara kwanza.`)}</p>}
    </div>}
    {notice && <p role="status" className="category-added">{notice}</p>}
    {failure && <p role="alert" className="category-failure">{failure}</p>}
    {total === 0
      ? <div className="category-empty"><p>{text('No business types yet. Partners need a business type before they can be listed.', 'Bado hakuna aina za biashara. Washirika wanahitaji aina ya biashara kabla ya kuorodheshwa.')}</p>
        {canManage && <Button kind="secondary" onClick={() => setAdding(true)}>{text('Add the first business type', 'Ongeza aina ya kwanza ya biashara')}</Button>}</div>
      : <DataTable rows={rows} columns={columns} filterable={false} externalPagination previousTimestamp={null} loading={result.isFetching}
        emptyMessage={query.trim() ? text(`No business type matches “${query.trim()}”.`, `Hakuna aina ya biashara inayolingana na “${query.trim()}”.`)
          : filteredType ? text(`No business types under ${typeName(filteredType)} yet.`, `Bado hakuna aina za biashara chini ya ${typeName(filteredType)}.`)
          : text('No business types here.', 'Hakuna aina za biashara hapa.')}/>}
    {adding && <AddCategoryDialog initialName={query.trim() && !rows.length ? query.trim() : ''} initialTypeId={filteredType?.id ?? ''} onCancel={() => setAdding(false)}
      onAdded={category => { setAdding(false); setQuery(''); setNotice(text(`Business type “${category.name}” was added.`, `“${category.name_sw ?? category.name}” imeongezwa.`)); }}/>}
    {addingType && <AddBusinessTypeDialog onCancel={() => setAddingType(false)}
      onAdded={type => { setAddingType(false); setTypeFilter(type.id); setNotice(text(`Category “${type.name}” was added.`, `Kundi “${type.name_sw}” limeongezwa.`)); }}/>}
    {deleting && <DeleteTaxonomyDialog target={deleting}
      currentVersion={(deleting.kind === 'category' ? categories.find(item => item.id === deleting.id) : byId.get(deleting.id))?.version ?? deleting.version}
      onCancel={() => setDeleting(null)} onFailed={message => { setDeleting(null); setFailure(message); }}
      onDeleted={target => { setDeleting(null); if (target.kind === 'type') setTypeFilter(ALL);
        setNotice(target.kind === 'category' ? text(`Business type “${target.name}” was deleted.`, `Aina ya biashara “${target.name}” imefutwa.`) : text(`Category “${target.name}” was deleted.`, `Kundi “${target.name}” limefutwa.`)); }}/>}
    {changing && <ChangeBusinessTypeDialog category={changing} types={types} onCancel={() => setChanging(null)}
      onChanged={category => { setChanging(null); const type = category.business_type_id ? byId.get(category.business_type_id) : undefined;
        setNotice(text(`“${category.name}” is now under ${type?.name ?? 'its new category'}.`, `“${category.name_sw ?? category.name}” sasa iko chini ya ${type?.name_sw ?? 'kundi lake jipya'}.`)); }}/>}
  </Panel>;
}
