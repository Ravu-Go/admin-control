import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { staffRequest } from '../api/staff-auth';
import type { components } from '../api/generated/admin';
import { Button, ConfirmDialog, type ConfirmedCommand } from '../design/components';
import { CriticalActionDialog } from './CriticalActionDialog';
import { useStaffSession } from './StaffSession';

type Props = { resource: 'payments' | 'trips'; id: string; version: number; busy: boolean; onRemoved: () => void };
const acknowledgement = z.object({ data: z.object({ removed: z.literal(true) }) });

export function RemoveRecordButton({ resource, id, version, busy, onRemoved }: Props) {
  const { session } = useStaffSession();
  const { i18n } = useTranslation();
  const [openedVersion, setOpenedVersion] = useState<number | null>(null);
  const [command, setCommand] = useState<ConfirmedCommand | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(false);
  const text = (en: string, sw: string) => i18n.language.startsWith('sw') ? sw : en;
  if (!session?.is_super_admin || !session.permissions.includes('access.manage') || !session.permissions.includes('access.approve')) return null;

  const title = resource === 'payments' ? text('Remove payment from normal views', 'Ondoa malipo kwenye orodha') : text('Remove trip from normal views', 'Ondoa safari kwenye orodha');
  const cancel = () => { setOpenedVersion(null); setCommand(null); };
  async function remove(proof: ConfirmedCommand) {
    if (busy || running || proof.version !== version) { cancel(); setError(true); return; }
    setRunning(true);
    setCommand(null);
    const payload: components['schemas']['ConsoleTripCommand'] = { version: proof.version, reason: proof.reason, confirmed: true };
    try {
      acknowledgement.parse(await staffRequest(
        `/api/v1/admin/console/${resource}/${encodeURIComponent(id)}/removal`, payload, undefined, false, proof.idempotencyKey,
      ));
      onRemoved();
    } catch {
      setError(true);
    } finally {
      setOpenedVersion(null);
      setRunning(false);
    }
  }

  return <>
    <Button kind="secondary" disabled={busy || running} onClick={() => { setOpenedVersion(version); setError(false); }}>
      {text('Remove record…', 'Ondoa rekodi…')}
    </Button>
    {error && <p role="alert">{text('Removal could not be confirmed. Reload and resolve any open work linked to this record before retrying.', 'Uondoaji haukuthibitishwa. Pakia tena na tatua kazi zilizo wazi kabla ya kujaribu tena.')}</p>}
    {openedVersion !== null && !command && !running && <ConfirmDialog
      title={title} version={openedVersion} currentVersion={version} canConfirm={!busy}
      confirmKind="danger" onCancel={cancel} onConfirm={async value => setCommand(value)}
    />}
    {command && <CriticalActionDialog action="access.manage" actionLabel={title}
      contextKey={JSON.stringify([resource, id, openedVersion, command])} onCancel={cancel} onVerified={() => { void remove(command); }}
    />}
  </>;
}
