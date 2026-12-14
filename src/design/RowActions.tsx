import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Menu } from '@base-ui/react/menu';
import { Tooltip } from '@base-ui/react/tooltip';
import { Icon } from './Icon';

/** One thing a person can do to a table row. */
export type RowAction = {
  /** Visible in the tooltip or menu, and the start of the accessible name. */
  label: string;
  icon: string;
  /** Navigates when set; otherwise onClick runs. */
  to?: string;
  state?: unknown;
  onClick?: () => void;
  disabled?: boolean;
  /** Destructive: red, and placed last in the menu after a divider. */
  danger?: boolean;
  /** Full accessible name when it must differ from the label, e.g. "View shop Kahawa". */
  name?: string;
  hidden?: boolean;
};

/**
 * Table row actions as an overflow menu: the few things done most often sit in the row as compact icon buttons
 * with tooltips, and everything else sits behind "…". Accessible names start with the visible label so
 * speech-input users can say what they see.
 */
export function RowActions({ primary = [], more = [], moreLabel, subject, children }: {
  primary?: RowAction[]; more?: RowAction[]; moreLabel: string; subject?: string; children?: ReactNode;
}) {
  const shown = primary.filter(action => !action.hidden);
  const menu = more.filter(action => !action.hidden);
  const safe = menu.filter(action => !action.danger);
  const danger = menu.filter(action => action.danger);
  const name = (action: RowAction) => action.name ?? (subject ? `${action.label} ${subject}` : action.label);
  return <Tooltip.Provider delay={250}><div className="row-actions">
    {shown.map(action => <RowIconAction key={action.label} action={action} name={name(action)}/>)}
    {children}
    {menu.length > 0 && <Menu.Root>
      <Menu.Trigger className="row-action" aria-label={subject ? `${moreLabel} ${subject}` : moreLabel}><Icon name="more" size={18}/></Menu.Trigger>
      <Menu.Portal><Menu.Positioner className="row-menu-positioner" sideOffset={6} align="end"><Menu.Popup className="row-menu">
        {[safe, danger].map((group, index) => <Fragment key={index}>
          {index === 1 && group.length > 0 && safe.length > 0 && <Menu.Separator className="row-menu-separator"/>}
          {group.map(action => action.to && !action.disabled
            ? <Menu.LinkItem key={action.label} className={`row-menu-item${action.danger ? ' is-danger' : ''}`} render={<Link to={action.to} state={action.state}/>}><Icon name={action.icon} size={16}/>{action.label}</Menu.LinkItem>
            : <Menu.Item key={action.label} className={`row-menu-item${action.danger ? ' is-danger' : ''}`} disabled={action.disabled} onClick={action.onClick}><Icon name={action.icon} size={16}/>{action.label}</Menu.Item>)}
        </Fragment>)}
      </Menu.Popup></Menu.Positioner></Menu.Portal>
    </Menu.Root>}
  </div></Tooltip.Provider>;
}

/** One compact icon button (or link) with its label in a tooltip. */
export function RowIconAction({ action, name }: { action: RowAction; name?: string }) {
  const className = `row-action${action.danger ? ' is-danger' : ''}`;
  const label = name ?? action.name ?? action.label;
  return <Tooltip.Root>
    <Tooltip.Trigger delay={250} render={action.to && !action.disabled
      ? <Link to={action.to} state={action.state} className={className} aria-label={label}/>
      : <button type="button" className={className} aria-label={label} disabled={action.disabled} onClick={action.onClick}/>}>
      <Icon name={action.icon} size={18}/>
    </Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Positioner sideOffset={6} className="row-tooltip-positioner"><Tooltip.Popup className="row-tooltip">{action.label}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
  </Tooltip.Root>;
}
