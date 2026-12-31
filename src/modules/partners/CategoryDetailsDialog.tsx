import { ActionToast } from '../../design/ActionToast';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { BusinessType, PartnerCategory } from '../../api/partners';
import { Button } from '../../design/components';
import { RowActions } from '../../design/RowActions';
import { eatDate, useCopy } from './partner-copy';

/**
 * One category (API business type) with every business type under it, opened from the row's View action. Staff who
 * manage partners move or delete a business type here, and add one straight into this category.
 */
export function CategoryDetailsDialog({ type, items, canManage, canMove, hint, notice, failure, onClose, onAdd, onUpdate, onMove, onDelete }: {
  type: BusinessType | undefined; items: PartnerCategory[]; canManage: boolean; canMove: boolean; hint: string; notice: string; failure: string;
  onClose: () => void; onAdd: () => void; onUpdate: () => void; onMove: (item: PartnerCategory) => void; onDelete: (item: PartnerCategory) => void;
}) {
  const { text, sw } = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  const name = type ? (sw ? type.name_sw : type.name) : text('No category', 'Bila kundi');
  const other = type ? (sw ? type.name : type.name_sw) : '';
  const benefits = type ? (sw ? type.benefits_sw ?? type.benefits : type.benefits) : null;
  return createPortal(<dialog ref={dialog} aria-labelledby={`${id}-title`} className="confirm-dialog category-view" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="category-view-head">
      <div>
        <h2 id={`${id}-title`}>{name}</h2>
        {other && <p lang={sw ? 'en' : 'sw'}>{other}</p>}
      </div>
      <button type="button" className="row-action" aria-label={text('Close', 'Funga')} onClick={onClose}>
        <svg width={18} height={18} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="icon"><use href="/icons/navigation.svg#close"/></svg>
      </button>
    </header>
    {type && <section className="category-view-benefits" aria-label={text('Member benefits', 'Manufaa kwa wanachama')}>
      <h3>{text('Member benefits', 'Manufaa kwa wanachama')}</h3>
      <p>{benefits || <span className="muted">{text('None listed yet.', 'Bado hakuna yaliyoorodheshwa.')}</span>}</p>
      {type && <p className="category-view-meta">{text(`Added ${eatDate(type.created_at)}`, `Imeongezwa ${eatDate(type.created_at)}`)}</p>}
    </section>}
    {hint && <p role="alert" className="category-failure">{hint}</p>}
    {notice && <ActionToast message={notice}/>}
    {failure && <ActionToast kind="error" message={failure}/>}
    <h3 className="category-view-count">{text(`${items.length} business ${items.length === 1 ? 'type' : 'types'}`, `Aina ${items.length} za biashara`)}</h3>
    {items.length === 0
      ? <p className="muted">{text('No business types under this category yet.', 'Bado hakuna aina za biashara chini ya kundi hili.')}</p>
      : <ul className="category-view-list">
        {items.map(item => <li key={item.id}>
          <span><strong>{item.name}</strong>{item.name_sw ? <small lang="sw">{item.name_sw}</small> : <small className="muted">{text('Not translated', 'Haijatafsiriwa')}</small>}</span>
          {canManage && <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={item.name} primary={[
            { label: type ? text('Change category', 'Badilisha kundi') : text('Set category', 'Weka kundi'), icon: type ? 'edit' : 'link', hidden: !canMove, onClick: () => onMove(item) },
            { label: text('Delete business type', 'Futa aina ya biashara'), icon: 'trash', danger: true, onClick: () => onDelete(item) }]}/>}
        </li>)}
      </ul>}
    <div className="dialog-actions">
      {canManage && type && <Button kind="secondary" onClick={onAdd}>{text('Add business type', 'Ongeza aina ya biashara')}</Button>}
      {canManage && type && <Button kind="secondary" onClick={onUpdate}>{text('Update category', 'Sasisha kundi')}</Button>}
      <Button kind="ghost" onClick={onClose}>{text('Close', 'Funga')}</Button>
    </div>
  </dialog>, document.body);
}
