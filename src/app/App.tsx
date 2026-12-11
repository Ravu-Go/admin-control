import { SupportInbox } from '../modules/support/SupportInbox';
import { ReportsScreen } from '../modules/reports/ReportsScreen';
import { ServiceOperationsScreen } from '../modules/services/ServiceOperationsScreen';
import { ProviderWorkspace, ProviderDraftScreen } from '../modules/services/ProviderGovernance';
import { ServicesScreen, ServiceRecord } from '../modules/services/ServicesScreen';
import { RedemptionReviewScreen } from '../modules/partners/RedemptionReview';
import { OfferGovernance } from '../modules/partners/OfferGovernance';
import { ProgrammeGovernance } from '../modules/referrals/ProgrammeGovernance';
import { ReferralInvestigation } from '../modules/referrals/ReferralInvestigation';
import { ReferralsScreen } from '../modules/referrals/ReferralsScreen';
import { PaymentsScreen } from '../modules/payments/PaymentsScreen';
import { PaymentReview } from '../modules/payments/PaymentEvidence';
import { MembershipsScreen, MembershipReview } from '../modules/memberships/MembershipsScreen';
import { MembershipDrafts } from '../modules/memberships/MembershipDrafts';
import { FleetScreen } from '../modules/memberships/Fleets';
import { TripsQueue, TripReview } from '../modules/trips/TripsScreens';
import { SosQueue, SosReview } from '../modules/sos/SosScreens';
import { VerificationQueue } from '../modules/verification/VerificationQueue';
import { VerificationReview } from '../modules/verification/VerificationReview';
import { AccountsScreen, AccountReviewScreen } from '../modules/accounts/AccountsScreen';
import { PartnersScreen } from '../modules/partners/PartnersScreen';
import { PartnerCreateScreen, PartnerEditScreen, PartnerRecordScreen } from '../modules/partners/PartnerRecord';
import { ShopReviewScreen } from '../modules/partners/ShopReview';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { AuditLogScreen } from '../modules/audit/AuditLogScreen';
import { AdminSections } from '../modules/settings/AdminSections';
import { useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { AppShell } from './Shell';
import { Button, BilingualPreview, ConfirmDialog, EvidencePanel, KeyboardHints, KpiCard, MaskedField, Panel, StatusBadge, Timeline } from '../design/components';
import { DataTable } from '../design/DataTable';
import { ConnectionLostState, EmptyState, LoadingState, PermissionState } from '../design/States';
import { exampleRecords, exampleTimeline } from './fixtures';
import { LoginPage, safeReturnPath } from './LoginPage';
import { useStaffSession } from './StaffSession';
import { AccountSecurityPage } from './AccountSecurity';
import { IdentityVerificationDialog } from '../design/IdentityVerificationDialog';
import { canOpenRoute, routePermissions } from './permissions';
import { StaffAccessScreen } from '../modules/administration/StaffAccessScreen';
import { OverviewScreen } from '../modules/overview/OverviewScreen';
import { AcceptStaffInvitation } from '../modules/administration/AcceptStaffInvitation';
import { CommunicationWorkspace } from '../modules/notifications/CommunicationWorkspace';
import { NotificationsScreen } from '../modules/notifications/NotificationCenter';

function ReauthenticationPreview() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  return <Panel title={t('reauthPreview')} description={t('reauthPreviewCopy')} showDescription>
    <Button onClick={() => { setNotice(''); setOpen(true); }}>{t('reauthPreview')}</Button>
    {notice && <p role="status">{notice}</p>}
    {open && <IdentityVerificationDialog preview contextKey="fictional-preview" canVerify deadline={Infinity}
      actionLabel={t('reauthPreview')} verify={async () => {}} onCancel={() => setOpen(false)}
      onVerified={() => { setNotice(t('savedPreview')); setOpen(false); }}/>}
  </Panel>;
}


function Playground() {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState('');
  const columns: ColumnDef<(typeof exampleRecords)[number]>[] = [
    { accessorKey: 'name', header: t('name') },
    { accessorKey: 'status', header: t('status'), cell: ({ row }) => <StatusBadge status={row.original.status} label={t(row.original.status === 'success' ? 'verified' : 'pending')}/> },
  ];
  return <>
    <div className="preview-intro"><strong>{t('preview')}</strong><p>{t('previewNote')}</p><Link to="/playground/states">A28 · {t('states')}</Link></div>
    <div className="playground-grid">
      <KpiCard label={t('componentTable')} value={null} detail={t('noFakeTotals')} context={t('preview')}/>
      <Panel title={t('confirmTitle')}><Button onClick={() => setConfirming(true)}>{t('previewConfirm')}</Button>{notice && <p role="status">{notice}</p>}<KeyboardHints hints={[{ keys: '/', action: t('searchLabel') }, { keys: 'Esc', action: t('cancel') }, { keys: 'Ctrl+Enter', action: t('confirm') }]}/></Panel>
      <Panel title={t('componentTable')}><DataTable rows={exampleRecords} columns={columns} previousTimestamp="10 Oct 2026, 09:40 EAT"/></Panel>
      <Panel title={t('masked')}><MaskedField label={t('contact')} maskedValue="+255 *** *** 014" version={1} currentVersion={1}/></Panel>
      <Panel title={t('timeline')}><Timeline items={exampleTimeline.map(item => ({ ...item, title: t('exampleReceived'), detail: t('exampleQueued') }))}/></Panel>
      <EvidencePanel label="DEMO-014"/>
      <Panel title={t('bilingual')}><BilingualPreview copy={{ en: 'This is a fictional message preview.', sw: 'Huu ni mfano wa ujumbe wa kubuni.' }} reviews={{ en: false, sw: false }}/></Panel>
    </div>
    {confirming && <ConfirmDialog title={t('previewConfirm')} version={1} currentVersion={1} canConfirm onCancel={() => setConfirming(false)} onConfirm={async () => { setNotice(t('savedPreview')); setConfirming(false); }}/ >}
  </>;
}
function StatesPlayground() {
  const { t } = useTranslation();
  const [notice, setNotice] = useState('');
  const preview = () => setNotice(t('savedPreview'));
  return <><div className="states-grid"><EmptyState onClear={preview}/><LoadingState previousTimestamp="09:40 EAT"/><ConnectionLostState draftRetained={false} onReconnect={preview}/><PermissionState onRequest={preview} onReload={preview}/></div>{notice && <p role="status">{notice}</p>}</>;
}
function NotConnected() {
  const { t } = useTranslation();
  return <Panel title={t('noFeature')} description={t('noFeatureCopy')} showDescription><Link className="button secondary" to="/">{t('returnPreview')}</Link></Panel>;
}
function AccessDenied() {
  const { t } = useTranslation();
  const { refresh } = useStaffSession();
  return <Panel title={t('permissionDenied')}><Button kind="secondary" onClick={() => void refresh()}>{t('reloadPermissions')}</Button></Panel>;
}
export function App() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { session, checking } = useStaffSession();
  if (pathname === '/accept-invitation') return <AcceptStaffInvitation/>;
  if (pathname === '/login') return <LoginPage/>;
  if (checking) return <div className="session-check" role="status">{t('checkingSession')}</div>;
  if (!session) return <Navigate to="/login" replace state={{ returnTo: safeReturnPath(pathname) }}/>;
  const states = pathname === '/playground/states';
  const denied = pathname in routePermissions && !canOpenRoute(session.permissions, pathname);
  if (import.meta.env.VITE_APP_ENV === 'production' && import.meta.env.VITE_DEMO_MODE === 'false') return <main className="production-gate"><h1>Ravu</h1><p>{t('noFeature')}</p></main>;
  if (pathname === '/administration/settings') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="settings"/>{denied ? <AccessDenied/> : <SettingsPage/>}</AppShell>;
  if (pathname === '/administration/audit') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="audit"/>{denied ? <AccessDenied/> : <AuditLogScreen/>}</AppShell>;
  if (pathname === '/administration' || pathname === '/administration/access') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="access"/><StaffAccessScreen/></AppShell>;
  return <AppShell title={t(pathname === '/account/security' ? 'accountSecurityTitle' : states ? 'states' : 'welcome')} description={t(states ? 'statesSubtitle' : 'subtitle')} bodyLayout={pathname.startsWith('/referrals') ? 'referrals' : pathname.startsWith('/payments') ? 'payments' : pathname.startsWith('/memberships') ? 'memberships' : pathname.startsWith('/trips') ? 'trips' : pathname.startsWith('/sos') ? 'sos' : pathname.startsWith('/verification') ? 'verification' : pathname.startsWith('/accounts') ? 'accounts' : 'default'} hideHeader={pathname.startsWith('/referrals') || (pathname === '/' && session.enabled_features.includes('overview')) || pathname.startsWith('/accounts') || pathname.startsWith('/partners') || pathname.startsWith('/verification') || pathname.startsWith('/sos') || pathname.startsWith('/trips') || pathname.startsWith('/memberships') || pathname.startsWith('/payments') || pathname.startsWith('/support') || pathname.startsWith('/reports') || pathname.startsWith('/services') || pathname.startsWith('/notifications') || pathname === '/account/security'}>{denied ? <AccessDenied/> : <Routes><Route path="/referrals" element={<ReferralsScreen/>}/><Route path="/referrals/programme" element={session.permissions.includes('referrals.read') && (session.permissions.includes('programmes.manage') || session.permissions.includes('programmes.approve')) ? <ProgrammeGovernance/> : <AccessDenied/>}/><Route path="/referrals/:referralId" element={session.permissions.includes('referrals.read') ? <ReferralInvestigation/> : <AccessDenied/>}/><Route path="/payments" element={<PaymentsScreen/>}/><Route path="/payments/:paymentId" element={session.permissions.includes('payments.read') ? <PaymentReview/> : <AccessDenied/>}/><Route path="/memberships" element={<MembershipsScreen/>}/><Route path="/memberships/fleets/:fleetId" element={session.permissions.includes('memberships.read') ? <FleetScreen/> : <AccessDenied/>}/><Route path="/memberships/drafts" element={session.permissions.includes('memberships.read') && (session.permissions.includes('plans.manage') || session.permissions.includes('plans.approve')) ? <MembershipDrafts/> : <AccessDenied/>}/><Route path="/memberships/:membershipId" element={session.permissions.includes('memberships.read') ? <MembershipReview/> : <AccessDenied/>}/><Route path="/trips" element={<TripsQueue/>}/><Route path="/trips/:tripId" element={session.permissions.includes('trips.read') ? <TripReview/> : <AccessDenied/>}/><Route path="/sos" element={<SosQueue/>}/><Route path="/sos/:incidentId" element={session.permissions.includes('sos.read') ? <SosReview/> : <AccessDenied/>}/><Route path="/" element={session.enabled_features.includes('overview') ? <OverviewScreen/> : <Playground/>}/><Route path="/verification" element={<VerificationQueue/>}/><Route path="/verification/:caseId" element={session.permissions.includes('verification.read') ? <VerificationReview/> : <AccessDenied/>}/><Route path="/accounts" element={<AccountsScreen/>}/><Route path="/reports" element={session.permissions.includes('reports.read') ? <ReportsScreen/> : <AccessDenied/>}/><Route path="/support" element={<SupportInbox/>}/><Route path="/support/:caseId" element={session.permissions.includes('support.read') ? <SupportInbox/> : <AccessDenied/>}/><Route path="/services" element={<ServicesScreen/>}/><Route path="/services/new" element={session.permissions.includes('services.manage') && session.permissions.includes('services.read') ? <ProviderWorkspace/> : <AccessDenied/>}/><Route path="/services/providers/:providerId/governance" element={session.permissions.includes('services.read') ? <ProviderWorkspace/> : <AccessDenied/>}/><Route path="/services/drafts/:draftId" element={session.permissions.includes('services.read') ? <ProviderDraftScreen/> : <AccessDenied/>}/><Route path="/services/providers/:recordId" element={session.permissions.includes('services.read') ? <ServiceRecord kind="provider"/> : <AccessDenied/>}/><Route path="/services/requests/:recordId" element={session.permissions.includes('services.read') ? <ServiceOperationsScreen/> : <AccessDenied/>}/><Route path="/partners" element={<PartnersScreen/>}/><Route path="/partners/new" element={session.permissions.includes('marketplace.manage') ? <PartnerCreateScreen/> : <AccessDenied/>}/><Route path="/partners/shops/:shopId" element={session.permissions.includes('marketplace.read') ? <ShopReviewScreen/> : <AccessDenied/>}/><Route path="/partners/redemptions/:redemptionId" element={session.permissions.includes('marketplace.read') ? <RedemptionReviewScreen/> : <AccessDenied/>}/><Route path="/partners/:partnerId/offers" element={session.permissions.includes('marketplace.read') ? <OfferGovernance/> : <AccessDenied/>}/><Route path="/partners/:partnerId" element={session.permissions.includes('marketplace.read') ? <PartnerRecordScreen/> : <AccessDenied/>}/><Route path="/partners/:partnerId/edit" element={session.permissions.includes('marketplace.manage') ? <PartnerEditScreen/> : <AccessDenied/>}/><Route path="/accounts/:accountId" element={session.permissions.includes('accounts.read') ? <AccountReviewScreen/> : <AccessDenied/>}/><Route path="/notifications" element={<NotificationsScreen/>}/><Route path="/notifications/manage" element={<CommunicationWorkspace/>}/><Route path="/account/security" element={<AccountSecurityPage/>}/><Route path="/playground/states" element={<StatesPlayground/>}/><Route path="/playground/reauthentication" element={import.meta.env.VITE_APP_ENV !== 'production' ? <ReauthenticationPreview/> : <NotConnected/>}/><Route path="*" element={<NotConnected/>}/></Routes>}</AppShell>;
}
