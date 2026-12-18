import { useEffect, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Panel } from '../../design/components';
import { Icon } from '../../design/Icon';
import { useOverviewCopy } from './overview-copy';
import { attentionTiles, availableDashboards, canSee, dashboards, homeDashboard, type Dashboard, type DashboardKey, type Tile } from './dashboards';
import { useDashboardSource } from './dashboard-sources';
import { OverviewScreen } from './OverviewScreen';
import './RoleDashboards.css';

type Language = 'en' | 'sw';
const text = (language: Language) => (copy: { en: string; sw: string }) => copy[language];

/** A signed-out session (401) clears the console, the same as on every other screen. */
function useExpiry(error: unknown) {
  const { clear } = useStaffSession();
  const expired = error instanceof StaffAuthError && error.status === 401;
  useEffect(() => { if (expired) clear(); }, [expired, clear]);
}

function QueueTile({ tile, language }: { tile: Tile; language: Language }) {
  const say = text(language);
  const result = useDashboardSource(tile.source, true);
  useExpiry(result.error);
  const value = result.data?.counts[tile.count];
  const number = new Intl.NumberFormat(language === 'sw' ? 'sw-TZ' : 'en-TZ');
  const tone = value && value > 0 ? tile.tone ?? '' : '';
  return <Link to={tile.href} className={`queue-tile ${tone ? `queue-tile-${tone}` : ''}`} aria-busy={result.isPending}>
    <span className="queue-tile-label"><Icon name={tile.icon}/>{say(tile.label)}</span>
    <strong>{result.isPending ? '…' : value === undefined ? '—' : number.format(value)}</strong>
    <small>{result.isError && value === undefined ? (language === 'sw' ? 'Haipatikani kwa sasa' : 'Unavailable right now') : say(tile.detail)}</small>
  </Link>;
}

function QueueList({ dashboard, language }: { dashboard: Dashboard; language: Language }) {
  const say = text(language);
  const result = useDashboardSource(dashboard.list.source, true);
  useExpiry(result.error);
  const locale = language === 'sw' ? 'sw-TZ' : 'en-TZ';
  const when = (value: string) => new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
  const rows = result.data?.rows.slice(0, 5) ?? [];
  return <Panel title={say(dashboard.list.title)} description={say(dashboard.list.description)} className="queue-list">
    {result.isPending ? <p role="status">{language === 'sw' ? 'Inapakia…' : 'Loading…'}</p>
      : result.isError ? <p role="alert">{language === 'sw' ? 'Orodha haipatikani kwa sasa.' : 'This list is unavailable right now.'}</p>
      : rows.length === 0 ? <p className="queue-list-empty"><Icon name="shield"/>{say(dashboard.list.empty)}</p>
      : <ul>{rows.map(row => <li key={row.id}><Link to={row.href}><span><strong>{row.title}</strong><small>{row.detail}</small></span><time dateTime={row.at}>{when(row.at)}</time></Link></li>)}</ul>}
    <Link className="queue-list-more" to={dashboard.list.href}>{language === 'sw' ? 'Fungua foleni' : 'Open the queue'} →</Link>
  </Panel>;
}

function RoleSection({ dashboard, language, heading }: { dashboard: Dashboard; language: Language; heading: 'h1' | 'h2' }) {
  const { session } = useStaffSession();
  const say = text(language);
  const permissions = session?.permissions ?? [];
  const tiles = dashboard.tiles.filter(tile => canSee(permissions, tile));
  const shortcuts = dashboard.shortcuts.filter(item => permissions.includes(item.permission));
  const Heading = heading;
  return <section className="role-dashboard-section" aria-labelledby={`dashboard-${dashboard.key}`}>
    <header><Heading id={`dashboard-${dashboard.key}`}>{say(dashboard.title)}</Heading><p>{say(dashboard.description)}</p></header>
    {tiles.length > 0 && <div className="queue-tiles">{tiles.map(tile => <QueueTile key={`${tile.source}-${tile.count}`} tile={tile} language={language}/>)}</div>}
    <div className="role-dashboard-body">
      {canSee(permissions, dashboard.list) && <QueueList dashboard={dashboard} language={language}/>}
      {shortcuts.length > 0 && <Panel title={language === 'sw' ? 'Njia za mkato' : 'Shortcuts'} className="role-shortcuts"><ul>{shortcuts.map(item => <li key={item.href}><Link to={item.href}><Icon name={item.icon}/>{say(item.label)}</Link></li>)}</ul></Panel>}
    </div>
  </section>;
}

/** Today's most urgent counts across every queue the viewer can open; shown on "My dashboard". */
export function AttentionStrip() {
  const { language } = useOverviewCopy();
  const { session } = useStaffSession();
  const tiles = attentionTiles.filter(tile => canSee(session?.permissions ?? [], tile));
  if (tiles.length === 0) return null;
  return <section className="attention-strip" aria-label={language === 'sw' ? 'Yanayohitaji hatua' : 'Needs attention'}>
    <h2>{language === 'sw' ? 'Yanayohitaji hatua' : 'Needs attention'}</h2>
    <div className="queue-tiles queue-tiles-compact">{tiles.map(tile => <QueueTile key={`${tile.source}-${tile.count}`} tile={tile} language={language}/>)}</div>
  </section>;
}

function Switcher({ value, onChange, options, language }: { value: string; onChange: (key: string) => void; options: { key: string; label: string }[]; language: Language }) {
  return <nav className="dashboard-switcher" aria-label={language === 'sw' ? 'Chagua dashibodi' : 'Choose a dashboard'}>
    {options.map(option => <button key={option.key} type="button" aria-pressed={option.key === value} onClick={() => onChange(option.key)}>{option.label}</button>)}
  </nav>;
}

function RolePage({ list, language, switcher }: { list: Dashboard[]; language: Language; switcher?: ReactNode }) {
  const { session } = useStaffSession();
  const firstName = session?.display_name.trim().split(/\s+/)[0] ?? '';
  const welcome = language === 'sw' ? 'Karibu tena' : 'Welcome back';
  const single = list.length === 1;
  return <div className="role-dashboard">
    {switcher}
    {!single && <div className="overview-heading"><h1>{firstName ? `${welcome}, ${firstName}` : welcome}</h1></div>}
    {list.length === 0 ? <Panel title={language === 'sw' ? 'Hakuna dashibodi' : 'No dashboard yet'}><p>{language === 'sw' ? 'Jukumu lako bado halina dashibodi. Tumia menyu kufungua kazi zako.' : 'Your role does not have a dashboard yet. Use the menu to open your work.'}</p></Panel>
      : list.map(dashboard => <RoleSection key={dashboard.key} dashboard={dashboard} language={language} heading={single ? 'h1' : 'h2'}/>)}
  </div>;
}

/**
 * Home page. The super administrator can switch between "My dashboard" (the full overview with an
 * attention row) and the dashboard each staff role sees; everyone else gets the dashboard for their grants.
 */
export function DashboardHome() {
  const { language } = useOverviewCopy();
  const { session } = useStaffSession();
  const [params, setParams] = useSearchParams();
  const permissions = session?.permissions ?? [];
  const superAdmin = session?.is_super_admin === true;

  if (!superAdmin) {
    const home = homeDashboard(permissions, false);
    return home.kind === 'overview' ? <OverviewScreen attention={<AttentionStrip/>}/> : <RolePage list={home.dashboards} language={language}/>;
  }

  const choices = availableDashboards(permissions, true);
  const options = [{ key: 'mine', label: language === 'sw' ? 'Dashibodi yangu' : 'My dashboard' },
    ...choices.flatMap(choice => choice.kind === 'role' ? [{ key: choice.dashboard.key, label: choice.dashboard.title[language] }] : [])];
  const requested = params.get('dashboard');
  const current = options.some(option => option.key === requested) ? requested! : 'mine';
  const choose = (key: string) => setParams(previous => {
    // Overview filters belong to "My dashboard"; a role dashboard has none.
    const next = key === 'mine' ? new URLSearchParams(previous) : new URLSearchParams();
    if (key === 'mine') next.delete('dashboard'); else next.set('dashboard', key);
    return next;
  });
  const switcher = <Switcher value={current} onChange={choose} options={options} language={language}/>;
  const dashboard = dashboards.find(item => item.key === (current as DashboardKey));
  return dashboard ? <RolePage list={[dashboard]} language={language} switcher={switcher}/> : <OverviewScreen switcher={switcher} attention={<AttentionStrip/>}/>;
}
