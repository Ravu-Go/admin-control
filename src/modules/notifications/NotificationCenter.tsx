import { ActionToast } from '../../design/ActionToast';
import { useStaffSession } from '../../app/StaffSession';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { loadNotifications, type StaffNotification } from '../../api/notifications';
import { Button, Panel, StatusBadge } from '../../design/components';
import { Icon } from '../../design/Icon';
import { PageHeader } from '../../design/PageHeader';
import { LoadingState } from '../../design/States';
import { Tabs, TabPanel, useQueryChoice } from '../../design/Tabs';
import { ago, describe, kindIcon, useCopy } from './notification-copy';
import { notificationKeys, useNotifications } from './NotificationsProvider';
import './Notifications.css';

/** Open, Mark as done and (for urgent alerts) Dismiss. */
function Actions({ item, compact = false, onOpen }: { item: StaffNotification; compact?: boolean; onOpen?: (() => void) | undefined }) {
  const { text } = useCopy();
  const { busy, dismiss, done } = useNotifications();
  const { title, link } = describe(item, text);
  if (item.status !== 'open') return null;
  return <div className="notification-actions">
    <Link className="button primary" to={link} onClick={onOpen} aria-label={`${text('Open', 'Fungua')} · ${title}`}>{text('Open', 'Fungua')}</Link>
    <Button kind="secondary" disabled={busy === item.id} onClick={() => void done(item)} aria-label={`${text('Mark as done', 'Weka imekamilika')} · ${title}`}>
      {busy === item.id ? text('Saving…', 'Inahifadhi…') : text('Mark as done', 'Weka imekamilika')}</Button>
    {item.urgency === 'urgent' && !item.dismissed && !compact && <Button kind="secondary" disabled={busy === item.id} onClick={() => void dismiss(item)}
      aria-label={`${text('Dismiss alert', 'Ondoa tahadhari')} · ${title}`}>{text('Dismiss alert', 'Ondoa tahadhari')}</Button>}
  </div>;
}

function Row({ item, compact = false, onOpen }: { item: StaffNotification; compact?: boolean; onOpen?: (() => void) | undefined }) {
  const { text, sw } = useCopy();
  const { title, detail } = describe(item, text);
  return <li className={`notification-row${item.urgency === 'urgent' && item.status === 'open' ? ' is-urgent' : ''}`}>
    <span className="notification-icon" aria-hidden="true"><Icon name={kindIcon[item.kind]} size={20}/></span>
    <div className="notification-text">
      <div className="notification-heading">
        {item.urgency === 'urgent' && item.status === 'open' && <StatusBadge status="danger" label={text('Urgent', 'Dharura')}/>}
        <strong>{title}</strong>
      </div>
      {!compact && <p>{detail}</p>}
      <small className="muted">{ago(item.urgent_since ?? item.raised_at, sw)}
        {item.status === 'done' && <> · {item.done_reason === 'resolved' ? text('Closed when the work was completed', 'Imefungwa kazi ilipokamilika')
          : text(`Done by ${item.done_by?.label ?? 'staff'}`, `Imekamilishwa na ${item.done_by?.label ?? 'mfanyakazi'}`)}{item.done_at ? ` · ${ago(item.done_at, sw)}` : ''}</>}
        {item.dismissed && item.status === 'open' && <> · {text('You dismissed the alert', 'Uliondoa tahadhari')}</>}</small>
    </div>
    <Actions item={item} compact={compact} onOpen={onOpen}/>
  </li>;
}

function DesktopAlerts() {
  const { text } = useCopy();
  const { desktop, enableDesktop } = useNotifications();
  if (desktop === 'unsupported') return <p className="muted">{text('This browser cannot show desktop alerts.', 'Kivinjari hiki hakiwezi kuonyesha tahadhari za kompyuta.')}</p>;
  if (desktop === 'granted') return <p className="desktop-alerts"><Icon name="check" size={16}/>{text('Desktop alerts are on for urgent items while the console is open.', 'Tahadhari za kompyuta zimewashwa kwa mambo ya dharura console ikiwa wazi.')}</p>;
  if (desktop === 'denied') return <p className="muted">{text('Desktop alerts are blocked. Allow notifications for this site in your browser settings.', 'Tahadhari za kompyuta zimezuiwa. Ruhusu arifa za tovuti hii kwenye mipangilio ya kivinjari.')}</p>;
  return <Button kind="secondary" icon="bell" onClick={() => void enableDesktop()}>{text('Turn on desktop alerts', 'Washa tahadhari za kompyuta')}</Button>;
}

/** Top-bar bell: open count, and a panel of the latest open items. */
export function NotificationBell() {
  const { text } = useCopy();
  const { list } = useNotifications();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', close); document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [open]);
  const counts = list?.meta.counts;
  const label = counts ? text(`Notifications, ${counts.open} open, ${counts.urgent} urgent`, `Arifa, ${counts.open} wazi, ${counts.urgent} za dharura`) : text('Notifications', 'Arifa');
  return <div className="notification-bell" ref={root}>
    <button type="button" className="bell-button" aria-label={label} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
      <Icon name="bell" size={20}/>{!!counts?.open && <span className={`bell-count${counts.urgent ? ' urgent' : ''}`} aria-hidden="true">{counts.open > 99 ? '99+' : counts.open}</span>}
    </button>
    {open && <div className="bell-panel" id={panelId} role="region" aria-label={text('Latest notifications', 'Arifa za karibuni')}>
      <div className="bell-panel-head"><strong>{text('Notifications', 'Arifa')}</strong><Link to="/notifications" onClick={() => setOpen(false)}>{text('View all', 'Tazama zote')}</Link></div>
      {!list ? <p className="muted">{text('Loading…', 'Inapakia…')}</p> : list.data.length === 0
        ? <p className="muted">{text('Nothing needs attention right now.', 'Hakuna kinachohitaji kushughulikiwa sasa.')}</p>
        : <ul className="notification-list">{list.data.slice(0, 6).map(item => <Row key={item.id} item={item} compact onOpen={() => setOpen(false)}/>)}</ul>}
    </div>}
  </div>;
}

/** Urgent items the signed-in staff member has not dismissed, pinned over every page until dismissed or done. */
export function UrgentAlerts() {
  const { text } = useCopy();
  const { list, notice } = useNotifications();
  const alerts = (list?.data ?? []).filter(item => item.urgency === 'urgent' && !item.dismissed);
  return <section className="urgent-alerts" aria-label={text('Urgent alerts', 'Tahadhari za dharura')} aria-live="polite">
    {alerts.slice(0, 3).map(item => <AlertCard key={item.id} item={item}/>)}
    {alerts.length > 3 && <Link className="urgent-more" to="/notifications">{text(`${alerts.length - 3} more urgent`, `${alerts.length - 3} zaidi za dharura`)}</Link>}
    {notice && <ActionToast message={notice}/>}
  </section>;
}

function AlertCard({ item }: { item: StaffNotification }) {
  const { text, sw } = useCopy();
  const { title, detail } = describe(item, text);
  return <article className="urgent-alert" aria-label={title}>
    <div className="urgent-alert-head"><Icon name="alert" size={20}/><strong>{title}</strong></div>
    <p>{detail} <small>{ago(item.urgent_since ?? item.raised_at, sw)}</small></p>
    <Actions item={item}/>
  </article>;
}

/** Full Notification Center page (sidebar Notifications). */
export function NotificationsScreen() {
  const { session } = useStaffSession();
  const { text } = useCopy();
  const { list, failed, notice } = useNotifications();
  const [view, setView] = useQueryChoice('view', ['open', 'done'] as const, 'open');
  const history = useQuery({ queryKey: notificationKeys.done, queryFn: ({ signal }) => loadNotifications('done', signal), enabled: view === 'done', retry: false });
  const items = view === 'open' ? list?.data : history.data?.data;
  const loading = view === 'open' ? !list && !failed : history.isPending;
  const error = view === 'open' ? failed : history.isError;
  return <div className="notifications-screen">
    <PageHeader action={session?.permissions.includes('communications.read') ? <Link className="button secondary" to="/notifications/manage">{text('Templates & campaigns', 'Violezo na kampeni')}</Link> : undefined} title={text('Notifications', 'Arifa')} subtitle={text('What needs your attention across the console', 'Kinachohitaji umakini wako kwenye console')}
      tabs={<Tabs label={text('Notification views', 'Mionekano ya arifa')} idPrefix="notifications" value={view} onChange={value => setView(value as typeof view)}
        items={[{ id: 'open', label: list ? text(`Open (${list.meta.counts.open})`, `Wazi (${list.meta.counts.open})`) : text('Open', 'Wazi') }, { id: 'done', label: text('Done', 'Zimekamilika') }]}/>}/>
    <TabPanel id={view} idPrefix="notifications">
      <Panel title={view === 'open' ? text('Needs attention', 'Inahitaji kushughulikiwa') : text('Done in the last 14 days', 'Zilizokamilika siku 14 zilizopita')}
        info={<><p>{text('Urgent: new SOS, trip disputes, access requests and verifications waiting over 2 hours. They pop up on every page, and as desktop alerts when the console is in the background.', 'Dharura: SOS mpya, migogoro ya safari, maombi ya ufikiaji na uhakiki unaosubiri zaidi ya saa 2. Huonekana kila ukurasa, na kama tahadhari za kompyuta console ikiwa nyuma.')}</p>
          <p>{text('Dismiss alert hides the pop-up for you only; the item stays open. Mark as done closes it for everyone and is recorded. Items also close by themselves when the work is completed, for example when an SOS is resolved.', 'Ondoa tahadhari huficha kwa ajili yako tu; jambo linabaki wazi. Weka imekamilika hulifunga kwa wote na hurekodiwa. Mambo pia hufungwa yenyewe kazi ikikamilika, kwa mfano SOS ikitatuliwa.')}</p>
          <p>{text('You only see items for records you are allowed to open.', 'Unaona mambo ya rekodi unazoruhusiwa kufungua tu.')}</p></>}>
        <div className="notifications-toolbar"><DesktopAlerts/></div>
        {notice && <ActionToast message={notice}/>}
        {loading ? <LoadingState previousTimestamp={null}/> : error ? <p role="alert">{text('Notifications could not be loaded. They will retry automatically.', 'Arifa hazikuweza kupakiwa. Zitajaribu tena zenyewe.')}</p>
          : !items?.length ? <p className="muted notifications-empty">{view === 'open' ? text('Nothing needs attention right now.', 'Hakuna kinachohitaji kushughulikiwa sasa.') : text('Nothing was completed in the last 14 days.', 'Hakuna kilichokamilika siku 14 zilizopita.')}</p>
            : <ul className="notification-list">{items.map(item => <Row key={item.id} item={item}/>)}</ul>}
      </Panel>
    </TabPanel>
  </div>;
}
