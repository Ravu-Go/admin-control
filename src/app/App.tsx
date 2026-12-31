import { ActionToast } from '../design/ActionToast';
import { NotificationsScreen } from '../modules/notifications/NotificationCenter';
import { PaymentsScreen } from '../modules/payments/PaymentsScreen';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { AuditLogScreen } from '../modules/audit/AuditLogScreen';
import { AdminSections } from '../modules/settings/AdminSections';
import { lazy, Suspense, useState } from 'react';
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
import { AcceptStaffInvitation } from '../modules/administration/AcceptStaffInvitation';
import { ResetPassword } from '../modules/administration/ResetPassword';

const SupportInbox = lazy(() => import('../modules/support/SupportInbox').then((module) => ({ default: module.SupportInbox })));
const ReportsScreen = lazy(() => import('../modules/reports/ReportsScreen').then((module) => ({ default: module.ReportsScreen })));
const ServiceOperationsScreen = lazy(() => import('../modules/services/ServiceOperationsScreen').then((module) => ({ default: module.ServiceOperationsScreen })));
const ProviderWorkspace = lazy(() => import('../modules/services/ProviderGovernance').then((module) => ({ default: module.ProviderWorkspace })));
const ProviderDraftScreen = lazy(() => import('../modules/services/ProviderGovernance').then((module) => ({ default: module.ProviderDraftScreen })));
const ServicesScreen = lazy(() => import('../modules/services/ServicesScreen').then((module) => ({ default: module.ServicesScreen })));
const ServiceRecord = lazy(() => import('../modules/services/ServicesScreen').then((module) => ({ default: module.ServiceRecord })));
const RedemptionReviewScreen = lazy(() => import('../modules/partners/RedemptionReview').then((module) => ({ default: module.RedemptionReviewScreen })));
const OfferGovernance = lazy(() => import('../modules/partners/OfferGovernance').then((module) => ({ default: module.OfferGovernance })));
const ProgrammeGovernance = lazy(() => import('../modules/referrals/ProgrammeGovernance').then((module) => ({ default: module.ProgrammeGovernance })));
const ReferralInvestigation = lazy(() => import('../modules/referrals/ReferralInvestigation').then((module) => ({ default: module.ReferralInvestigation })));
const RewardRequestRecord = lazy(() => import('../modules/referrals/RewardApprovals').then((module) => ({ default: module.RewardRequestRecord })));
const ReferralsScreen = lazy(() => import('../modules/referrals/ReferralsScreen').then((module) => ({ default: module.ReferralsScreen })));
const PaymentReview = lazy(() => import('../modules/payments/PaymentEvidence').then((module) => ({ default: module.PaymentReview })));
const MembershipsScreen = lazy(() => import('../modules/memberships/MembershipsScreen').then((module) => ({ default: module.MembershipsScreen })));
const MembershipReview = lazy(() => import('../modules/memberships/MembershipsScreen').then((module) => ({ default: module.MembershipReview })));
const MembershipDrafts = lazy(() => import('../modules/memberships/MembershipDrafts').then((module) => ({ default: module.MembershipDrafts })));
const FleetScreen = lazy(() => import('../modules/memberships/Fleets').then((module) => ({ default: module.FleetScreen })));
const TripsQueue = lazy(() => import('../modules/trips/TripsScreens').then((module) => ({ default: module.TripsQueue })));
const TripReview = lazy(() => import('../modules/trips/TripsScreens').then((module) => ({ default: module.TripReview })));
const DeliveriesQueue = lazy(() => import('../modules/trips/DeliveriesScreens').then((module) => ({ default: module.DeliveriesQueue })));
const DeliveryReview = lazy(() => import('../modules/trips/DeliveriesScreens').then((module) => ({ default: module.DeliveryReview })));
const DeliveryCashQueue = lazy(() => import('../modules/trips/DeliveriesScreens').then((module) => ({ default: module.DeliveryCashQueue })));
const SosQueue = lazy(() => import('../modules/sos/SosScreens').then((module) => ({ default: module.SosQueue })));
const SosReview = lazy(() => import('../modules/sos/SosScreens').then((module) => ({ default: module.SosReview })));
const VerificationQueue = lazy(() => import('../modules/verification/VerificationQueue').then((module) => ({ default: module.VerificationQueue })));
const VerificationReview = lazy(() => import('../modules/verification/VerificationReview').then((module) => ({ default: module.VerificationReview })));
const AccountsScreen = lazy(() => import('../modules/accounts/AccountsScreen').then((module) => ({ default: module.AccountsScreen })));
const AccountReviewScreen = lazy(() => import('../modules/accounts/AccountsScreen').then((module) => ({ default: module.AccountReviewScreen })));
const PartnersScreen = lazy(() => import('../modules/partners/PartnersScreen').then((module) => ({ default: module.PartnersScreen })));
const PartnerCreateScreen = lazy(() => import('../modules/partners/PartnerRecord').then((module) => ({ default: module.PartnerCreateScreen })));
const PartnerEditScreen = lazy(() => import('../modules/partners/PartnerRecord').then((module) => ({ default: module.PartnerEditScreen })));
const PartnerRecordScreen = lazy(() => import('../modules/partners/PartnerRecord').then((module) => ({ default: module.PartnerRecordScreen })));
const ShopReviewScreen = lazy(() => import('../modules/partners/ShopReview').then((module) => ({ default: module.ShopReviewScreen })));
const DashboardHome = lazy(() => import('../modules/overview/RoleDashboards').then((module) => ({ default: module.DashboardHome })));
const CommunicationWorkspace = lazy(() => import('../modules/notifications/CommunicationWorkspace').then((module) => ({ default: module.CommunicationWorkspace })));

function ReauthenticationPreview() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  return <Panel title={t('reauthPreview')} description={t('reauthPreviewCopy')} showDescription>
    <Button onClick={() => { setNotice(''); setOpen(true); }}>{t('reauthPreview')}</Button>
    {notice && <ActionToast message={notice}/>}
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
      <Panel title={t('confirmTitle')}><Button onClick={() => setConfirming(true)}>{t('previewConfirm')}</Button>{notice && <ActionToast message={notice}/>}<KeyboardHints hints={[{ keys: '/', action: t('searchLabel') }, { keys: 'Esc', action: t('cancel') }, { keys: 'Ctrl+Enter', action: t('confirm') }]}/></Panel>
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
  return <><div className="states-grid"><EmptyState onClear={preview}/><LoadingState previousTimestamp="09:40 EAT"/><ConnectionLostState draftRetained={false} onReconnect={preview}/><PermissionState onRequest={preview} onReload={preview}/></div>{notice && <ActionToast message={notice}/>}</>;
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
  if (pathname === '/reset-password') return <ResetPassword/>;
  if (pathname === '/login') return <LoginPage/>;
  if (checking) return <div className="session-check" role="status">{t('checkingSession')}</div>;
  if (!session) return <Navigate to="/login" replace state={{ returnTo: safeReturnPath(pathname) }}/>;
  const states = pathname === '/playground/states';
  const denied = pathname in routePermissions && !canOpenRoute(session.permissions, pathname);
  if (import.meta.env.VITE_APP_ENV === 'production' && import.meta.env.VITE_DEMO_MODE === 'false') return <main className="production-gate"><h1>Ravu</h1><p>{t('noFeature')}</p></main>;
  if (pathname === '/administration/settings') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="settings"/>{denied ? <AccessDenied/> : <SettingsPage/>}</AppShell>;
  if (pathname === '/administration/audit') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="audit"/>{denied ? <AccessDenied/> : <AuditLogScreen/>}</AppShell>;
  if (pathname === '/administration' || pathname === '/administration/access') return <AppShell title={t('administration')} description="" hideHeader><AdminSections current="access"/><StaffAccessScreen/></AppShell>;
  return <AppShell title={t(pathname === '/account/security' ? 'accountSecurityTitle' : states ? 'states' : 'welcome')} description={t(states ? 'statesSubtitle' : 'subtitle')} bodyLayout={pathname.startsWith('/referrals') ? 'referrals' : pathname.startsWith('/payments') ? 'payments' : pathname.startsWith('/memberships') ? 'memberships' : pathname.startsWith('/trips') ? 'trips' : pathname.startsWith('/sos') ? 'sos' : pathname.startsWith('/verification') ? 'verification' : pathname.startsWith('/accounts') ? 'accounts' : 'default'} hideHeader={pathname.startsWith('/referrals') || (pathname === '/' && session.enabled_features.includes('overview')) || pathname.startsWith('/accounts') || pathname.startsWith('/partners') || pathname.startsWith('/verification') || pathname.startsWith('/sos') || pathname.startsWith('/trips') || pathname.startsWith('/memberships') || pathname.startsWith('/payments') || pathname.startsWith('/support') || pathname.startsWith('/reports') || pathname.startsWith('/services') || pathname.startsWith('/notifications') || pathname === '/account/security'}>{denied ? <AccessDenied/> : <Suspense fallback={<p role="status">{t('loading')}</p>}><Routes><Route path="/referrals" element={<ReferralsScreen/>}/><Route path="/referrals/programme" element={session.permissions.includes('referrals.read') && (session.permissions.includes('programmes.manage') || session.permissions.includes('programmes.approve')) ? <ProgrammeGovernance/> : <AccessDenied/>}/><Route path="/referrals/rewards/:rewardId" element={session.permissions.includes('referrals.read') ? <RewardRequestRecord/> : <AccessDenied/>}/><Route path="/referrals/:referralId" element={session.permissions.includes('referrals.read') ? <ReferralInvestigation/> : <AccessDenied/>}/><Route path="/payments" element={<PaymentsScreen/>}/><Route path="/payments/:paymentId" element={session.permissions.includes('payments.read') ? <PaymentReview/> : <AccessDenied/>}/><Route path="/memberships" element={<MembershipsScreen/>}/><Route path="/memberships/fleets/:fleetId" element={session.permissions.includes('memberships.read') ? <FleetScreen/> : <AccessDenied/>}/><Route path="/memberships/drafts" element={session.permissions.includes('memberships.read') && (session.permissions.includes('plans.manage') || session.permissions.includes('plans.approve')) ? <MembershipDrafts/> : <AccessDenied/>}/><Route path="/memberships/:membershipId" element={session.permissions.includes('memberships.read') ? <MembershipReview/> : <AccessDenied/>}/><Route path="/trips" element={<TripsQueue/>}/><Route path="/trips/deliveries" element={session.permissions.includes('trips.read') ? <DeliveriesQueue/> : <AccessDenied/>}/><Route path="/trips/deliveries/:deliveryId" element={session.permissions.includes('trips.read') ? <DeliveryReview/> : <AccessDenied/>}/><Route path="/trips/cash" element={session.permissions.includes('trips.read') ? <DeliveryCashQueue/> : <AccessDenied/>}/><Route path="/trips/:tripId" element={session.permissions.includes('trips.read') ? <TripReview/> : <AccessDenied/>}/><Route path="/sos" element={<SosQueue/>}/><Route path="/sos/:incidentId" element={session.permissions.includes('sos.read') ? <SosReview/> : <AccessDenied/>}/><Route path="/" element={session.enabled_features.includes('overview') ? <DashboardHome/> : session.permissions.includes('overview.read') ? <Playground/> : <AccessDenied/>}/><Route path="/verification" element={<VerificationQueue/>}/><Route path="/verification/:caseId" element={session.permissions.includes('verification.read') ? <VerificationReview/> : <AccessDenied/>}/><Route path="/accounts" element={<AccountsScreen/>}/><Route path="/reports" element={session.permissions.includes('reports.read') ? <ReportsScreen/> : <AccessDenied/>}/><Route path="/support" element={<SupportInbox/>}/><Route path="/support/:caseId" element={session.permissions.includes('support.read') ? <SupportInbox/> : <AccessDenied/>}/><Route path="/services" element={<ServicesScreen/>}/><Route path="/services/new" element={session.permissions.includes('services.manage') && session.permissions.includes('services.read') ? <ProviderWorkspace/> : <AccessDenied/>}/><Route path="/services/providers/:providerId/governance" element={session.permissions.includes('services.read') ? <ProviderWorkspace/> : <AccessDenied/>}/><Route path="/services/drafts/:draftId" element={session.permissions.includes('services.read') ? <ProviderDraftScreen/> : <AccessDenied/>}/><Route path="/services/providers/:recordId" element={session.permissions.includes('services.read') ? <ServiceRecord kind="provider"/> : <AccessDenied/>}/><Route path="/services/requests/:recordId" element={session.permissions.includes('services.read') ? <ServiceOperationsScreen/> : <AccessDenied/>}/><Route path="/partners" element={<PartnersScreen/>}/><Route path="/partners/new" element={session.permissions.includes('marketplace.manage') ? <PartnerCreateScreen/> : <AccessDenied/>}/><Route path="/partners/shops/:shopId" element={session.permissions.includes('marketplace.read') ? <ShopReviewScreen/> : <AccessDenied/>}/><Route path="/partners/redemptions/:redemptionId" element={session.permissions.includes('marketplace.read') ? <RedemptionReviewScreen/> : <AccessDenied/>}/><Route path="/partners/:partnerId/offers" element={session.permissions.includes('marketplace.read') ? <OfferGovernance/> : <AccessDenied/>}/><Route path="/partners/:partnerId" element={session.permissions.includes('marketplace.read') ? <PartnerRecordScreen/> : <AccessDenied/>}/><Route path="/partners/:partnerId/edit" element={session.permissions.includes('marketplace.manage') ? <PartnerEditScreen/> : <AccessDenied/>}/><Route path="/accounts/:accountId" element={session.permissions.includes('accounts.read') ? <AccountReviewScreen/> : <AccessDenied/>}/><Route path="/notifications" element={<NotificationsScreen/>}/><Route path="/notifications/manage" element={<CommunicationWorkspace/>}/><Route path="/account/security" element={<AccountSecurityPage/>}/><Route path="/playground/states" element={<StatesPlayground/>}/><Route path="/playground/reauthentication" element={import.meta.env.VITE_APP_ENV !== 'production' ? <ReauthenticationPreview/> : <NotConnected/>}/><Route path="*" element={<NotConnected/>}/></Routes></Suspense>}</AppShell>;
}
