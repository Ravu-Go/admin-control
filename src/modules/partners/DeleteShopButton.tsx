import { useState } from 'react';
import { deleteShopPermanently, type ConsoleShop } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, type ConfirmedCommand } from '../../design/components';
import { useCopy } from './partner-copy';
import { RowIconAction } from '../../design/RowActions';

type Props = { shop: ConsoleShop; busy: boolean; onDeleted: (name: string) => void; /** A table row's trash icon instead of a labelled button. */ compact?: boolean };

/** Super Administrator only: permanently delete a merchant shop after a named confirmation and fresh step-up proof. */
export function DeleteShopButton({ shop, busy, onDeleted, compact = false }: Props) {
  const { text } = useCopy();
  const { session } = useStaffSession();
  const [openedVersion, setOpenedVersion] = useState<number | null>(null);
  const [command, setCommand] = useState<ConfirmedCommand | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<'in_use' | 'failed' | null>(null);
  if (!session?.is_super_admin || !session.permissions.includes('access.manage') || !session.permissions.includes('access.approve')) return null;

  const title = `${text('Delete shop permanently · cannot be undone', 'Futa duka kabisa · haiwezi kutenguliwa')}: ${shop.name}`;
  const cancel = () => { setOpenedVersion(null); setCommand(null); };
  async function remove(proof: ConfirmedCommand) {
    if (busy || running || proof.version !== shop.version) { cancel(); setError('failed'); return; }
    setRunning(true);
    setCommand(null);
    try {
      await deleteShopPermanently(shop.id, { version: proof.version, reason: proof.reason, confirmed: true }, proof.idempotencyKey);
      onDeleted(shop.name);
    } catch (failure) {
      setError(failure instanceof StaffAuthError && failure.code === 'shop_in_use' ? 'in_use' : 'failed');
    } finally {
      setOpenedVersion(null);
      setRunning(false);
    }
  }

  return <>
    {compact ? <RowIconAction name={`${text('Delete permanently', 'Futa kabisa')} ${shop.name}`} action={{ label: text('Delete permanently…', 'Futa kabisa…'), icon: 'trash', danger: true,
      disabled: busy || running, onClick: () => { setOpenedVersion(shop.version); setError(null); } }}/>
      : <Button kind="secondary" disabled={busy || running} aria-label={`${text('Delete permanently', 'Futa kabisa')} ${shop.name}`}
      onClick={() => { setOpenedVersion(shop.version); setError(null); }}>
      {text('Delete permanently…', 'Futa kabisa…')}
    </Button>}
    {error && <p role="alert">{error === 'in_use'
      ? text('Offer requests refer to this shop, so it cannot be deleted permanently. Archive it instead.', 'Maombi ya ofa yanahusiana na duka hili, kwa hiyo haliwezi kufutwa kabisa. Lihifadhi badala yake.')
      : text('The shop was not deleted. Reload the list and try again.', 'Duka halikufutwa. Pakia orodha upya ujaribu tena.')}</p>}
    {openedVersion !== null && !command && !running && <ConfirmDialog
      title={title} version={openedVersion} currentVersion={shop.version} canConfirm={!busy}
      confirmKind="danger" onCancel={cancel} onConfirm={async value => setCommand(value)}
    />}
    {command && <CriticalActionDialog action="access.manage" actionLabel={title}
      contextKey={JSON.stringify(['shops', shop.id, openedVersion, command])} onCancel={cancel} onVerified={() => { void remove(command); }}
    />}
  </>;
}
