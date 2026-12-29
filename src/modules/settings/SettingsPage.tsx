import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../design/components';
import { IntegrationHealthPanel, OperationalSettingsPanel } from './OperationalSettingsPanel';
import { PageHeader } from '../../design/PageHeader';
import { Tabs, TabPanel, useQueryChoice } from '../../design/Tabs';
import { SystemSettingsScreen } from './SystemSettingsScreen';
import { DeliveryTariffsPanel } from './DeliveryTariffsPanel';
import { MobileAppSettings } from './MobileAppSettings';

const settingsTabs = ['dispatch', 'delivery', 'integrations', 'policies', 'app', 'mobile'] as const;
type SettingsTab = typeof settingsTabs[number];

/** A24: each tab renders only its own panel, and the selected tab lives in ?tab= so reloads and links keep it. */
export function SettingsPage() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text = (en: string, translation: string) => sw ? translation : en;
  const [reviewing, setReviewing] = useState(false);
  const [tab, setTab] = useQueryChoice<SettingsTab>('tab', settingsTabs, 'app');
  const labels: Record<SettingsTab, string> = {
    dispatch: text('Dispatch and areas', 'Usafirishaji na maeneo'), delivery: text('Delivery prices', 'Bei za usafirishaji'), integrations: text('Integrations', 'Miunganisho'),
    policies: text('Policies', 'Sera'), app: text('App configuration', 'Usanidi wa programu'), mobile: text('Mobile app', 'Programu ya simu'),
  };
  const canReview = tab === 'dispatch' || tab === 'policies';
  return <div className="system-settings-page">
    <PageHeader title={text('System settings and integrations', 'Mipangilio ya mfumo na miunganisho')}
      subtitle={text('Draft configuration · No secrets displayed · Publishing needs permission, a reason and confirmation', 'Usanidi wa rasimu · Hakuna siri zinazoonyeshwa · Kuchapisha kunahitaji ruhusa, sababu na uthibitisho')}
      action={canReview ? <Button icon="compare" aria-pressed={reviewing} onClick={() => setReviewing(value => !value)}>{text('Review changes…', 'Hakiki mabadiliko…')}</Button> : undefined}
      tabs={<Tabs idPrefix="settings" label={text('System settings sections', 'Sehemu za mipangilio ya mfumo')} value={tab} onChange={id => { setReviewing(false); setTab(id as SettingsTab); }} items={settingsTabs.map(id => ({ id, label: labels[id] }))}/>}/>
    <TabPanel idPrefix="settings" id={tab}>
      {canReview && <OperationalSettingsPanel key={tab} settingKey={tab === 'dispatch' ? 'dispatch_radius' : 'verification_sla'} text={text} reviewing={reviewing} onReview={setReviewing}/>}
      {tab === 'delivery' && <DeliveryTariffsPanel/>}
      {tab === 'integrations' && <IntegrationHealthPanel text={text}/>}
      {tab === 'app' && <SystemSettingsScreen/>}
      {tab === 'mobile' && <MobileAppSettings/>}
    </TabPanel>
  </div>;
}
