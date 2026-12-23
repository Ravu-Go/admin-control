import { useState } from 'react';
import { deleteShopPermanently, type ConsoleShop } from '../../api/partners';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { useStaffSession } from '../../app/StaffSession';
import { Button, ConfirmDialog, type ConfirmedCommand } from '../../design/components';
import { useCopy } from './partner-copy';
import { RowIconAction } from '../../design/RowActions';

type Props = { shop: ConsoleShop; busy: boolean; onDeleted: (notice: string) => void; /** A table row's trash icon instead of a labelled button. */ compact?: boolean };

/** Super Administrator only: permanently delete a merchant shop after a named confirmation and fresh step-up proof. */
export function DeleteShopButton({ shop, busy, onDeleted, compact = false }: Props) {
  const { text } = useCopy();
  const { session } = useStaffSession();
  const [openedVersion, setOpenedVersion] = useState<number | null>(null);
  const [command, setCommand] = useState<ConfirmedCommand | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(false);
  if (!session?.is_super_admin || !session.permissions.includes('access.manage') || !session.permissions.includes('access.approve')) return null;

  const title = `${text('Delete shop permanently · cannot be undone', 'Futa duka kabisa · haiwezi kutenguliwa')}: ${shop.name}`;
  const cancel = () => { setOpenedVersion(null); setCommand(null); };
  async function remove(proof: ConfirmedCommand) {
    if (busy || running || proof.version !== shop.version) { cancel(); setError(true); return; }
    setRunning(true);
    setCommand(null);
    try {
      const result = await deleteShopPermanently(shop.id, { version: proof.version, reason: proof.reason, confirmed: true }, proof.idempotencyKey);
      onDeleted(result.records_kept
        ? text(`${shop.name} was deleted permanently. Its orders, payments and offer history stay under “Deleted shop”.`, `${shop.name} limefutwa kabisa. Oda, malipo na historia ya ofa zake zinabaki chini ya “Duka lililofutwa”.`)
        : text(`${shop.name} was deleted permanently. The audit log keeps who deleted it and why.`, `${shop.name} limefutwa kabisa. Kumbukumbu za ukaguzi zinahifadhi aliyelifuta na sababu.`));
    } catch {
      setError(true);
    } finally {
      setOpenedVersion(null);
      setRunning(false);
    }
  }

  return <>
    {compact ? <RowIconAction name={`${text('Delete permanently', 'Futa kabisa')} ${shop.name}`} action={{ label: text('Delete permanently…', 'Futa kabisa…'), icon: 'trash', danger: true,
      disabled: busy || running, onClick: () => { setOpenedVersion(shop.version); setError(false); } }}/>
      : <Button kind="secondary" disabled={busy || running} aria-label={`${text('Delete permanently', 'Futa kabisa')} ${shop.name}`}
      onClick={() => { setOpenedVersion(shop.version); setError(false); }}>
      {text('Delete permanently…', 'Futa kabisa…')}
    </Button>}
    {error && <p role="alert">{text('The shop was not deleted. Reload the list and try again.', 'Duka halikufutwa. Pakia orodha upya ujaribu tena.')}</p>}
    {openedVersion !== null && !command && !running && <ConfirmDialog
      title={title} description={<ul>
        <li>{text('The shop, its branches, products, team, licence and documents are erased.', 'Duka, matawi, bidhaa, timu, leseni na hati zake vinafutwa.')}</li>
        <li>{text('Open orders and bookings are cancelled and members are told. Its offers stop and its partner listing moves to Deleted partners.', 'Oda na miadi iliyo wazi inaghairiwa na wanachama wanaarifiwa. Ofa zake zinasimama na mshirika wake anahamia Washirika waliofutwa.')}</li>
        <li>{text('Orders, payments, refunds, reviews and offer history are kept under “Deleted shop”.', 'Oda, malipo, marejesho, maoni na historia ya ofa vinahifadhiwa chini ya “Duka lililofutwa”.')}</li>
      </ul>} version={openedVersion} currentVersion={shop.version} canConfirm={!busy}
      confirmKind="danger" onCancel={cancel} onConfirm={async value => setCommand(value)}
    />}
    {command && <CriticalActionDialog action="access.manage" actionLabel={title}
      contextKey={JSON.stringify(['shops', shop.id, openedVersion, command])} onCancel={cancel} onVerified={() => { void remove(command); }}
    />}
  </>;
}
