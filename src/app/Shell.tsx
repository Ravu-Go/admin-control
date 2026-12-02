import { SosLiveProvider, useSosLive } from '../modules/sos/SosLive';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { navigation } from './navigation';
import { Icon } from '../design/Icon';
import { BrandLogo } from './BrandLogo';
import { PageHeader } from '../design/PageHeader';
import { useStaffSession } from './StaffSession';
import { signOutStaff } from '../api/staff-auth';
import { canOpenRoute } from './permissions';
import { NotificationBell, UrgentAlerts } from '../modules/notifications/NotificationCenter';
import { NotificationsProvider, useNotifications } from '../modules/notifications/NotificationsProvider';

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { session, clear } = useStaffSession();
  const live=useSosLive();const sosCount=live.openCount??(!session?.enabled_features.includes('sos')?session?.open_sos_count??null:null);
  const alerts = useNotifications().list?.meta.counts.alerts ?? 0;
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  return <aside className={`sidebar ${open ? 'is-open' : ''}`}>
    <div className="brand"><BrandLogo/><span className="brand-badge">{t('staffPortal')}</span></div>
    <nav aria-label={t('navigation')}>
      {navigation.map(({ group, items }) => <section key={group} aria-labelledby={`nav-${group}`}>
        <h2 id={`nav-${group}`} className={`nav-group group-${group}`}>{t(group)}</h2>
        {items.map(([key, href, icon, y]) => !canOpenRoute(session?.permissions ?? [], href) ? <span key={key} className="nav-item nav-disabled" aria-disabled="true" style={{ top: y }}><Icon name={icon}/><span>{t(key)}</span></span> : <NavLink key={key} to={href} end={href === '/'} onClick={onNavigate} style={{ top: y }} className={({ isActive }) => `nav-item ${isActive || key === 'administration' && pathname.startsWith('/playground') ? 'active' : ''}`}>
          <Icon name={icon}/><span>{t(key)}</span>{key === 'sos' && session && sosCount !== null && <span className="sos-count" aria-label={t('openSos', { count: sosCount })}>{sosCount}</span>}
          {key === 'notifications' && alerts > 0 && <span className="sos-count" aria-label={t('urgentNotifications', { count: alerts })}>{alerts}</span>}
        </NavLink>)}
      </section>)}
    </nav>
    <div className="sidebar-profile"><Icon name="shield" size={24}/><div><strong>{session?.role}</strong><small>{t('location')}</small></div></div>
    <button className="security-link" type="button" disabled={signingOut} onClick={() => { setSigningOut(true); setLogoutError(false); void signOutStaff().then(clear).catch(() => setLogoutError(true)).finally(() => setSigningOut(false)); }}><Icon name="logout"/>{t(signingOut ? 'signingOut' : 'signOut')}</button>
    {logoutError && <p role="alert" className="logout-error">{t('logoutFailed')}</p>}
    <small className="sidebar-footer">RAVU CONTROL CENTRE</small>
  </aside>;
}

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const { t, i18n } = useTranslation();
  const { session } = useStaffSession();
  const live=useSosLive();const sosCount=live.openCount??(!session?.enabled_features.includes('sos')?session?.open_sos_count??null:null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key === '/' && !target?.closest('input,textarea,[contenteditable="true"]')) { event.preventDefault(); search.current?.focus(); }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  return <header className="topbar">
    <button className="menu-button" aria-label={t('menu')} onClick={onMenu}><Icon name="menu"/></button>
    <div className="global-search"><input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search')} aria-label={t('searchLabel')}/><kbd>/</kbd>{query.length > 0 && <div className="search-results" role="status">{t('noFeature')}</div>}</div>
    <div className="topbar-actions">
      {canOpenRoute(session?.permissions ?? [], '/sos') && <NavLink to="/sos" className="button danger topbar-sos">{sosCount === null ? t('sos') : t('openSos', { count: sosCount })}</NavLink>}
      <NotificationBell/>
      <button className="language" aria-label={i18n.language === 'en' ? 'EN · Switch to Swahili' : 'SW · Badili kwenda Kiingereza'} onClick={() => void i18n.changeLanguage(i18n.language === 'en' ? 'sw' : 'en')}>{i18n.language === 'en' ? 'EN' : 'SW'}</button>
      <NavLink to="/account/security" className="role-chip"><strong>{session?.role}</strong><small>{t('changePassword')}</small></NavLink>
    </div>
  </header>;
}

export function AppShell({ children, title, description, hideHeader = false, bodyLayout = 'default' }: { children: ReactNode; title: string; description: string; hideHeader?: boolean; bodyLayout?: 'referrals' | 'default' | 'accounts' | 'verification' | 'sos' | 'trips' | 'memberships' | 'payments' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { t } = useTranslation();
  return <SosLiveProvider><NotificationsProvider><div className="app-shell"><a className="skip-link" href="#main">{t('skip')}</a>
    <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)}/><TopBar onMenu={() => setMenuOpen(!menuOpen)}/>
    <main id="main" tabIndex={-1}>{!hideHeader && <PageHeader title={title} subtitle={description}/>}<div className={`page-body${bodyLayout === 'default' ? '' : ` page-body-${bodyLayout}`}`} data-testid="playground-body">{children}</div></main>
  <UrgentAlerts/></div></NotificationsProvider></SosLiveProvider>;
}
