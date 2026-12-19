import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { changeOperationalSetting, readIntegrationHealth, readOperationalSetting, type OperationalSettingKey, type SettingAction } from '../../api/operational-settings';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { Button, Panel } from '../../design/components';
import { ProtectedPaymentAction, useExpiry } from '../payments/PaymentsScreen';

type Text = (en: string, sw: string) => string;

export function IntegrationHealthPanel({ text }: { text: Text }) {
  const { session } = useStaffSession();
  const allowed = !!session?.permissions.includes('integrations.read');
  const result = useQuery({ queryKey: ['integration-health'], queryFn: ({ signal }) => readIntegrationHealth(signal), enabled: allowed, retry: false });
  useExpiry(result.error);
  const labels = {
    mobile_money: text('Mobile money', 'Pesa kwa simu'), card_payments: text('Card payments', 'Malipo kwa kadi'),
    authentication: text('SMS sign-in', 'Kuingia kwa SMS'), verification: text('Automated verification', 'Uthibitishaji wa kiotomatiki'),
    whatsapp: 'WhatsApp', maps: text('Maps and routing', 'Ramani na njia'),
  };
  const statuses = { connected: text('Connected', 'Imeunganishwa'), degraded: text('Degraded', 'Ina matatizo'), not_connected: text('Not connected', 'Haijaunganishwa') };
  return <Panel title={text('Integration status', 'Hali ya miunganisho')}>
    {!allowed || (result.error instanceof StaffAuthError && result.error.status === 403) ? <p role="status">{text('Integration health requires read permission.', 'Hali ya miunganisho inahitaji ruhusa ya kusoma.')}</p>
      : result.isPending ? <p role="status">{text('Loading integration health…', 'Inapakia hali ya miunganisho…')}</p>
      : result.isError ? <><p role="alert">{text('Integration health is unavailable.', 'Hali ya miunganisho haipatikani.')}</p><Button kind="secondary" onClick={() => void result.refetch()}>{text('Retry', 'Jaribu tena')}</Button></>
      : <><p>{text('Connected means there is provider evidence from the last seven days. Degraded means the provider is configured and recent evidence is unavailable.', 'Imeunganishwa ina maana kuna ushahidi wa mtoa huduma wa siku saba zilizopita. Ina matatizo ina maana mtoa huduma amesanidiwa na hakuna ushahidi wa karibuni.')}</p>
        <dl className="settings-health">{result.data.map(item => <div key={item.key}><dt>{labels[item.key]}</dt><dd><strong>{statuses[item.status]}</strong>
          {item.last_evidence_at && <time dateTime={item.last_evidence_at}>{new Intl.DateTimeFormat(text('en-TZ', 'sw-TZ'), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Dar_es_Salaam' }).format(new Date(item.last_evidence_at))} EAT</time>}</dd></div>)}</dl></>}
  </Panel>;
}

export function OperationalSettingsPanel({ settingKey, text, reviewing, onReview }: { settingKey: OperationalSettingKey; text: Text; reviewing: boolean; onReview: (open: boolean) => void }) {
  const { session } = useStaffSession();
  const queryClient = useQueryClient();
  const queryKey = ['operational-setting', settingKey];
  const result = useQuery({ queryKey, queryFn: ({ signal }) => readOperationalSetting(settingKey, signal), retry: false });
  useExpiry(result.error);
  const [number, setNumber] = useState<string | null>(null);
  const [command, setCommand] = useState<{ action: SettingAction; version: number; number: number } | null>(null);
  const isDispatch = settingKey === 'dispatch_radius';
  const label = isDispatch ? text('Dispatch radius (km)', 'Umbali wa kutafuta dereva (km)') : text('Verification review target (hours)', 'Lengo la uhakiki (saa)');
  const live = result.data;
  const canManage = !!session?.permissions.includes('settings.manage');
  const canApprove = !!session?.permissions.includes('settings.approve');
  const own = live?.requested_by === session?.staff_id;
  const canEdit = canManage && (!live?.status || live.status === 'published' || live.status === 'rejected' || (live.status === 'draft' && own));
  const canPublish = canManage && (live?.status === 'approved' || (!!session?.is_super_admin && (live?.status === 'draft' || live?.status === 'pending')));
  const input = number ?? String(live?.status === 'draft' ? live.proposed_number : live?.effective_number ?? '');
  const parsed = Number(input);
  const max = isDispatch ? 15 : 168;
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= max && parsed !== live?.effective_number;
  const actions: Record<SettingAction, string> = {
    draft: text('Save draft', 'Hifadhi rasimu'), submit: text('Submit for review', 'Wasilisha kwa uhakiki'),
    approve: text('Approve changes', 'Idhinisha mabadiliko'), reject: text('Reject changes', 'Kataa mabadiliko'),
    publish: text('Publish changes', 'Chapisha mabadiliko'),
  };
  if (!live) return <Panel title={label}>{result.isError ? <><p role="alert">{text('Could not load this setting.', 'Mpangilio haukupakiwa.')}</p><Button kind="secondary" onClick={() => void result.refetch()}>{text('Retry', 'Jaribu tena')}</Button></>
    : <p role="status">{text('Loading setting…', 'Inapakia mpangilio…')}</p>}</Panel>;
  const statuses = { draft: text('Draft', 'Rasimu'), pending: text('Awaiting review', 'Inasubiri uhakiki'), approved: text('Approved', 'Imeidhinishwa'),
    rejected: text('Rejected', 'Imekataliwa'), published: text('Published', 'Imechapishwa') };
  const start = (action: SettingAction) => setCommand({ action, version: live.version, number: parsed });
  return <Panel title={label}>
    <p>{isDispatch ? text('Applies to new driver searches.', 'Inatumika kwa utafutaji mpya wa madereva.') : text('Applies to verification cases opened after publication.', 'Inatumika kwa kesi mpya za uhakiki baada ya kuchapisha.')}</p>
    <dl className="settings-health"><div><dt>{text('Current value', 'Thamani ya sasa')}</dt><dd>{live.effective_number} · {live.published ? statuses.published : text('Default', 'Chaguo-msingi')}</dd></div>
      {live.status && live.status !== 'published' && <div><dt>{text('Proposed value', 'Thamani iliyopendekezwa')}</dt><dd>{live.proposed_number} · {statuses[live.status]}</dd></div>}</dl>
    {canEdit && <div className="payments-actions"><label>{label} <input type="number" min={1} max={max} step={1} value={input} onChange={event => setNumber(event.target.value)}/></label>
      <Button disabled={!valid || !!command} onClick={() => start('draft')}>{actions.draft}</Button></div>}
    {reviewing && (!live.status || live.status === 'published' || live.status === 'rejected') && <p role="status">{text('There are no pending changes to review.', 'Hakuna mabadiliko yanayosubiri uhakiki.')}</p>}
    {reviewing && live.status && ['draft', 'pending', 'approved'].includes(live.status) && <section aria-label={text('Change review', 'Uhakiki wa mabadiliko')}>
      <p>{text('Current → proposed', 'Sasa → pendekezo')} · {live.effective_number} → {live.proposed_number}</p>
      <div className="payments-actions">
        {live.status === 'draft' && canManage && own && <Button disabled={!!command} onClick={() => start('submit')}>{actions.submit}</Button>}
        {live.status === 'pending' && canApprove && !own && <><Button disabled={!!command} onClick={() => start('approve')}>{actions.approve}</Button><Button kind="secondary" disabled={!!command} onClick={() => start('reject')}>{actions.reject}</Button></>}
        {canPublish && <Button disabled={!!command} onClick={() => start('publish')}>{actions.publish}</Button>}
      </div>
    </section>}
    {command && <ProtectedPaymentAction title={actions[command.action]} action={command.action === 'approve' || command.action === 'reject' ? 'settings.approve' : 'settings.manage'}
      contextKey={JSON.stringify([settingKey, command])} version={command.version} currentVersion={live.version} valid={!result.isError}
      onCancel={() => setCommand(null)} execute={async proof => {
        const next = await changeOperationalSetting(settingKey, command.action, proof, command.number);
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, next);
        setNumber(null);
        setCommand(null);
        if (next.status === 'published' || next.status === 'rejected') onReview(false);
      }}/>}
  </Panel>;
}
