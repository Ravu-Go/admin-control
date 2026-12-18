import { forwardRef, type SelectHTMLAttributes } from 'react';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  /** Extra class for the wrapper, for layout (width) only. Visual styling belongs to the shared .select rules. */
  fieldClassName?: string;
  /** form (48px, matches text inputs) or compact (42px, matches toolbar buttons and filter rows). */
  density?: 'form' | 'compact';
};

/**
 * The admin's one dropdown. It stays a native <select> (OS keyboard and type-ahead, mobile pickers, form and
 * label semantics, react-hook-form refs), drawn with the shared closed-control style: 48px (42px compact), 2px hairline,
 * button radius, hover/focus/invalid/disabled states and one chevron that turns when the list opens. Where the browser
 * supports `appearance: base-select`, the open list is drawn like the row menu (styles.css); elsewhere it is the OS list.
 * With base-select, arrow keys on a closed select open the list instead of stepping the value (the ARIA combobox pattern).
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className = '', fieldClassName = '', density = 'form', children, ...props }, ref) {
  return <span className={`select-field ${fieldClassName}`.trim()}>
    <select ref={ref} className={`select${density === 'compact' ? ' is-compact' : ''} ${className}`.trim()} {...props}>{children}</select>
    <svg className="select-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg>
  </span>;
});
