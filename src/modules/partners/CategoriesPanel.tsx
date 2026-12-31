import { ActionToast } from '../../design/ActionToast';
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
import { useCopy, useExpiry } from './partner-copy';
import { Failure } from './PartnersScreen';
import { RowActions } from '../../design/RowActions';
import { CategoryDetailsDialog } from './CategoryDetailsDialog';

const fold = (value: string) => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();
const UNLINKED = 'unlinked';
const CHIPS = 8;

/** One table row: a category (API business type) and the business types (API partner categories) under it. */
type Group = { id: string; type: BusinessType | undefined; items: PartnerCategory[]; matches: Set<string> };

/**
 * Categories (API business types, e.g. Health & Welfare) as one row each, with the business types under them
 * (API partner categories, e.g. Pharmacies) as chips. Row actions are View, Update and Delete; View lists the
 * business types, where they are moved, deleted or added. Every change is audited; deleting needs a reason and
 * fresh step-up proof, and a category can be deleted only once nothing is under it.
 */
export function CategoriesPanel() {
  const { text, sw } = useCopy();
  const { session } = useStaffSession();
  const canManage = !!session?.permissions.includes('marketplace.manage');
  const result = useQuery({ queryKey: ['partner-categories'], queryFn: ({ signal }) => loadPartnerCategories(signal), retry: false });
  const typesResult = useQuery({ queryKey: ['business-types'], queryFn: ({ signal }) => loadBusinessTypes(signal), retry: false });
  useExpiry(result.error ?? typesResult.error);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<{ typeId: string } | null>(null);
  const [addingType, setAddingType] = useState(false);
  const [updating, setUpdating] = useState<BusinessType | null>(null);
  const [viewing, setViewing] = useState<{ id: string; hint: string } | null>(null);
  const [changing, setChanging] = useState<PartnerCategory | null>(null);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<TaxonomyDeletion | null>(null);
  const [failure, setFailure] = useState('');
  const reset = () => { setNotice(''); setFailure(''); };
  const types = useMemo(() => typesResult.data ?? [], [typesResult.data]);
  const byId = useMemo(() => new Map(types.map(type => [type.id, type])), [types]);
  const typeName = (type: BusinessType | undefined) => type ? (sw ? type.name_sw : type.name) : text('No category', 'Bila kundi');
  const benefitsOf = (type: BusinessType | undefined) => (type ? (sw ? type.benefits_sw ?? type.benefits : type.benefits) : null) ?? '';
  const categories = useMemo(() => result.data ?? [], [result.data]);
  // Every category, alphabetical, with its business types; business types not linked yet gather in a last "No category" row.
  const groups = useMemo(() => {
    const itemsOf = (typeId: string) => categories.filter(item => typeId === UNLINKED ? !(item.business_type_id && byId.has(item.business_type_id)) : item.business_type_id === typeId)
      .sort((a, b) => a.name.localeCompare(b.name));
    const all: Group[] = [...types].sort((a, b) => a.name.localeCompare(b.name)).map(type => ({ id: type.id, type, items: itemsOf(type.id), matches: new Set<string>() }));
    const unlinked = itemsOf(UNLINKED);
    if (unlinked.length) all.push({ id: UNLINKED, type: undefined, items: unlinked, matches: new Set() });
    return all;
  }, [categories, types, byId]);
  // The lists are small and unpaged, so search runs here: a category shows when its name or any business type under it matches.
  const rows = useMemo(() => {
    const search = fold(query);
    if (!search) return groups;
    return groups.flatMap(group => {
      const own = !!group.type && [group.type.name, group.type.name_sw].some(part => fold(part).includes(search));
      const matches = new Set(group.items.filter(item => [item.name, item.name_sw ?? ''].some(part => fold(part).includes(search))).map(item => item.id));
      return own || matches.size ? [{ ...group, matches }] : [];
    });
  }, [groups, query]);
  const viewed = viewing ? groups.find(group => group.id === viewing.id) : undefined;
  const startDelete = (group: Group) => {
    if (!group.type) return;
    reset();
    if (group.items.length) {
      const count = group.items.length;
      setViewing({ id: group.id, hint: text(`To delete ${typeName(group.type)}, first move or delete the ${count === 1 ? 'business type' : `${count} business types`} under it.`,
        `Ili kufuta ${typeName(group.type)}, kwanza hamisha au futa aina ${count} za biashara zilizo chini yake.`) });
      return;
    }
    setDeleting({ kind: 'type', id: group.type.id, name: typeName(group.type), version: group.type.version });
  };
  const columns: ColumnDef<Group>[] = [
    { id: 'category', header: text('Category', 'Kundi'), cell: ({ row }) => {
      const { type, items } = row.original;
      return <span className="category-type">
        <strong>{typeName(type)}</strong>
        {type ? <small lang={sw ? 'en' : 'sw'}>{sw ? type.name : type.name_sw}</small> : <small>{text('Not linked yet', 'Bado haijaunganishwa')}</small>}
        <small className="category-type-count">{text(`${items.length} business ${items.length === 1 ? 'type' : 'types'}`, `Aina ${items.length} za biashara`)}</small>
      </span>;
    } },
    { id: 'types', header: text('Business types', 'Aina za biashara'), cell: ({ row }) => {
      const { items, matches } = row.original;
      if (!items.length) return <span className="muted">{text('None yet', 'Bado hakuna')}</span>;
      // Matching business types come first so a search shows why the row is here.
      const ordered = matches.size ? [...items.filter(item => matches.has(item.id)), ...items.filter(item => !matches.has(item.id))] : items;
      const shown = ordered.slice(0, CHIPS);
      return <ul className="category-chips" aria-label={text(`Business types under ${typeName(row.original.type)}`, `Aina za biashara chini ya ${typeName(row.original.type)}`)}>
        {shown.map(item => <li key={item.id} className={matches.has(item.id) ? 'is-match' : undefined} lang={sw && item.name_sw ? 'sw' : undefined}>{sw && item.name_sw ? item.name_sw : item.name}</li>)}
        {ordered.length > CHIPS && <li className="category-chips-more"><button type="button" onClick={() => { reset(); setViewing({ id: row.original.id, hint: '' }); }}>
          {text(`+${ordered.length - CHIPS} more`, `+${ordered.length - CHIPS} zaidi`)}</button></li>}
      </ul>;
    } },
    { id: 'benefits', header: text('Member benefits', 'Manufaa kwa wanachama'), cell: ({ row }) => benefitsOf(row.original.type)
      ? <span className="category-benefits-cell">{benefitsOf(row.original.type)}</span> : <span className="muted">—</span> },
    { id: 'actions', header: () => <span className="sr-only">{text('Actions', 'Vitendo')}</span>, cell: ({ row }) => {
      const group = row.original;
      const subject = typeName(group.type);
      return <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={subject} primary={[
        { label: text('View', 'Angalia'), icon: 'eye', onClick: () => { reset(); setViewing({ id: group.id, hint: '' }); } },
        { label: text('Update', 'Sasisha'), icon: 'edit', hidden: !canManage || !group.type, onClick: () => { reset(); setUpdating(group.type ?? null); } },
        { label: text('Delete', 'Futa'), icon: 'trash', danger: true, hidden: !canManage || !group.type, onClick: () => startDelete(group) }]}/>;
    } },
  ];
  if (result.isPending || typesResult.isPending) return <LoadingState previousTimestamp={null}/>;
  if (result.isError) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  if (typesResult.isError) return <Failure error={typesResult.error} retry={() => void typesResult.refetch()}/>;
  const total = categories.length;
  const summary = text(`${types.length} categories · ${total} business types`, `Makundi ${types.length} · aina ${total} za biashara`);
  const count = query.trim() ? text(`${rows.length} of ${groups.length} categories`, `Makundi ${rows.length} kati ya ${groups.length}`) : summary;
  return <Panel title={text('Categories and business types', 'Makundi na aina za biashara')}
    info={<><p>{text('Each row is one category, the section riders see in the app, with the business types under it, for example Pharmacies under Health & Welfare. View a category to see all its business types and member benefits.', 'Kila mstari ni kundi moja, sehemu ambayo madereva huiona kwenye programu, pamoja na aina za biashara zilizo chini yake, kwa mfano Maduka ya dawa chini ya Afya na ustawi. Angalia kundi kuona aina zake zote za biashara na manufaa kwa wanachama.')}</p>
      <p>{text('Adding, updating, moving or deleting is audited and needs a reason. Deleting also asks you to confirm your identity.', 'Kuongeza, kusasisha, kuhamisha au kufuta hukaguliwa na huhitaji sababu. Kufuta pia kunakuomba uthibitishe utambulisho wako.')}</p>
      <p>{text('A business type can be deleted only when no partner uses it, and a category only when no business type is under it.', 'Aina ya biashara inaweza kufutwa tu ikiwa hakuna mshirika anayeitumia, na kundi tu ikiwa hakuna aina ya biashara chini yake.')}</p></>}>
    <ListToolbar count={count}
      search={{ label: text('Search categories and business types', 'Tafuta makundi na aina za biashara'), value: query, onChange: setQuery, placeholder: text('Category or business type', 'Kundi au aina ya biashara'), clearLabel: text('Clear search', 'Futa utafutaji') }}
      action={canManage ? <>
        <Button kind="secondary" onClick={() => { reset(); setAddingType(true); }}>{text('Add category', 'Ongeza kundi')}</Button>
        <Button onClick={() => { reset(); setAdding({ typeId: '' }); }}>{text('Add business type', 'Ongeza aina ya biashara')}</Button></> : undefined}/>
    {!viewing && notice && <ActionToast message={notice}/>}
    {!viewing && failure && <ActionToast kind="error" message={failure}/>}
    {groups.length === 0
      ? <div className="category-empty"><p>{text('No categories yet. Partners need a business type in a category before they can be listed.', 'Bado hakuna makundi. Washirika wanahitaji aina ya biashara ndani ya kundi kabla ya kuorodheshwa.')}</p>
        {canManage && <Button kind="secondary" onClick={() => setAddingType(true)}>{text('Add the first category', 'Ongeza kundi la kwanza')}</Button>}</div>
      : <div className="category-groups"><DataTable rows={rows} columns={columns} filterable={false} externalPagination previousTimestamp={null} loading={result.isFetching}
        emptyMessage={text(`No category or business type matches “${query.trim()}”.`, `Hakuna kundi wala aina ya biashara inayolingana na “${query.trim()}”.`)}/></div>}
    {viewing && <CategoryDetailsDialog type={viewed?.type} items={viewed?.items ?? []} canManage={canManage} canMove={types.length > 0} hint={viewing.hint} notice={notice} failure={failure}
      onClose={() => { setViewing(null); reset(); }}
      onAdd={() => { reset(); setAdding({ typeId: viewed?.type?.id ?? '' }); }}
      onUpdate={() => { reset(); setUpdating(viewed?.type ?? null); }}
      onMove={item => { reset(); setChanging(item); }}
      onDelete={item => { reset(); setDeleting({ kind: 'category', id: item.id, name: item.name, version: item.version }); }}/>}
    {adding && <AddCategoryDialog initialName={query.trim() && !rows.length ? query.trim() : ''} initialTypeId={adding.typeId} onCancel={() => setAdding(null)}
      onAdded={category => { setAdding(null); setQuery(''); setNotice(text(`Business type “${category.name}” was added.`, `“${category.name_sw ?? category.name}” imeongezwa.`)); }}/>}
    {addingType && <AddBusinessTypeDialog onCancel={() => setAddingType(false)}
      onAdded={type => { setAddingType(false); setNotice(text(`Category “${type.name}” was added.`, `Kundi “${type.name_sw}” limeongezwa.`)); }}/>}
    {updating && <AddBusinessTypeDialog key={updating.id} type={byId.get(updating.id) ?? updating} onCancel={() => setUpdating(null)}
      onAdded={type => { setUpdating(null); setNotice(text(`Category “${type.name}” was updated.`, `Kundi “${type.name_sw}” limesasishwa.`)); }}/>}
    {deleting && <DeleteTaxonomyDialog target={deleting}
      currentVersion={(deleting.kind === 'category' ? categories.find(item => item.id === deleting.id) : byId.get(deleting.id))?.version ?? deleting.version}
      onCancel={() => setDeleting(null)} onFailed={message => { setDeleting(null); setFailure(message); }}
      onDeleted={target => { setDeleting(null); if (target.kind === 'type') setViewing(null);
        setNotice(target.kind === 'category' ? text(`Business type “${target.name}” was deleted.`, `Aina ya biashara “${target.name}” imefutwa.`) : text(`Category “${target.name}” was deleted.`, `Kundi “${target.name}” limefutwa.`)); }}/>}
    {changing && <ChangeBusinessTypeDialog category={changing} types={types} onCancel={() => setChanging(null)}
      onChanged={category => { setChanging(null); const type = category.business_type_id ? byId.get(category.business_type_id) : undefined;
        setNotice(text(`“${category.name}” is now under ${type?.name ?? 'its new category'}.`, `“${category.name_sw ?? category.name}” sasa iko chini ya ${type?.name_sw ?? 'kundi lake jipya'}.`)); }}/>}
  </Panel>;
}
