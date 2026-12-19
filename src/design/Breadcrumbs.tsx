import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export type Crumb = { label: string; to?: string | undefined };

/**
 * Where a page sits: section › (sub-section) › current page. Earlier steps link back (parent links may carry a
 * list's filters); the last is the current page. On phones only "‹ parent" shows, which is the step people need.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const { t } = useTranslation();
  const parent = [...items].reverse().find((item, index) => index > 0 && item.to);
  return <nav className="breadcrumbs" aria-label={t('breadcrumb')}>
    <ol>{items.map((item, index) => {
      const last = index === items.length - 1;
      return <li key={`${index}-${item.label}`} className={item === parent ? 'is-parent' : undefined}>
        {!last && item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current={last ? 'page' : undefined}>{item.label}</span>}
        {!last && <svg className="breadcrumbs-separator" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>}
      </li>;
    })}</ol>
  </nav>;
}
