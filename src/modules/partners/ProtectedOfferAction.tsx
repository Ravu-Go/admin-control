import { useRef, useState } from 'react';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { Button, ConfirmDialog, Panel, type ConfirmedCommand } from '../../design/components';
import { useCopy } from './partner-copy';

/**
 * A confirmed, step-up protected offer action: a reason + confirmation dialog, then a fresh password
 * check, then execute. Shared by the governed proposal view and the offers list (pausing a live offer).
 */
export function ProtectedOfferAction({ title, permission, contextKey, version, currentVersion, valid, onCancel, execute, reasonOptional = false }: {
  title: string; permission: 'marketplace.manage' | 'marketplace.approve'; contextKey: string; version: number; currentVersion: number;
  valid: boolean; onCancel: () => void; execute: (command: ConfirmedCommand) => Promise<void>; reasonOptional?: boolean;
}) {
  const { text } = useCopy(); const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [failed, setFailed] = useState(false); const inFlight = useRef(false);
  if (failed) return <Panel title={text('Action was not confirmed', 'Hatua haijathibitishwa')}><p role="alert">{text('Reload current records before retrying. Your request key is retained and a fresh password check is required.', 'Pakia rekodi za sasa kabla ya kurudia. Ufunguo wa ombi lako umehifadhiwa na uhakiki mpya wa nenosiri unahitajika.')}</p><div className="offer-actions"><Button disabled={!valid || version !== currentVersion} onClick={() => setFailed(false)}>{text('Verify and retry', 'Thibitisha na ujaribu tena')}</Button><Button kind="secondary" onClick={onCancel}>{text('Close', 'Funga')}</Button></div></Panel>;
  if (command) return <CriticalActionDialog action={permission} actionLabel={title} contextKey={contextKey} onCancel={onCancel} onVerified={() => { if (!valid || version !== currentVersion || inFlight.current) { setFailed(true); return; } inFlight.current = true; void execute(command).catch(() => setFailed(true)).finally(() => { inFlight.current = false; }); }}/>;
  return <ConfirmDialog title={title} reasonOptional={reasonOptional} version={version} currentVersion={currentVersion} canConfirm={valid} onCancel={onCancel} onConfirm={async value => setCommand(value)}/>;
}
