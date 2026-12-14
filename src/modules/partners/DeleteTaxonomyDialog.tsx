import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { deleteBusinessType, deletePartnerCategory } from '../../api/partners';
import { StaffAuthError } from '../../api/staff-auth';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { ConfirmDialog, type ConfirmedCommand } from '../../design/components';
import { useCopy } from './partner-copy';

export type TaxonomyDeletion = { kind: 'category' | 'type'; id: string; name: string; version: number };

/**
 * Delete a partner category or a business type: a named confirmation with an audited reason, then fresh
 * marketplace.manage proof. The server refuses a category any partner uses and a business type that still has
 * categories; the failure says what to move first.
 */
export function DeleteTaxonomyDialog({ target, currentVersion, onCancel, onDeleted, onFailed }: {
  target: TaxonomyDeletion; currentVersion: number; onCancel: () => void; onDeleted: (target: TaxonomyDeletion) => void; onFailed: (message: string) => void;
}) {
  const { text } = useCopy();
  const queryClient = useQueryClient();
  const [command, setCommand] = useState<ConfirmedCommand | null>(null);
  const [running, setRunning] = useState(false);
  const title = target.kind === 'category'
    ? `${text('Delete category', 'Futa aina')}: ${target.name}`
    : `${text('Delete business type', 'Futa aina ya biashara')}: ${target.name}`;

  async function remove(proof: ConfirmedCommand) {
    if (running) return;
    setRunning(true);
    setCommand(null);
    const body = { version: proof.version, reason: proof.reason, confirmed: true as const };
    try {
      if (target.kind === 'category') await deletePartnerCategory(target.id, body, proof.idempotencyKey);
      else await deleteBusinessType(target.id, body, proof.idempotencyKey);
      onDeleted(target);
    } catch (failure) {
      const code = failure instanceof StaffAuthError ? failure.code : '';
      onFailed(code === 'category_in_use'
        ? text(`Partners still use “${target.name}”, so it was not deleted. Move them to another category first.`, `Washirika bado wanatumia “${target.name}”, kwa hiyo haikufutwa. Wahamishe kwenda aina nyingine kwanza.`)
        : code === 'business_type_in_use'
          ? text(`Categories are still listed under “${target.name}”, so it was not deleted. Move them to another business type or delete them first.`, `Bado kuna aina chini ya “${target.name}”, kwa hiyo haikufutwa. Zihamishe kwenda aina nyingine ya biashara au uzifute kwanza.`)
          : code === 'version_conflict'
            ? text(`“${target.name}” changed since you opened it. Check the list and try again.`, `“${target.name}” imebadilika tangu uifungue. Angalia orodha ujaribu tena.`)
            : text(`“${target.name}” was not deleted. Reload the list and try again.`, `“${target.name}” haikufutwa. Pakia orodha upya ujaribu tena.`));
    } finally {
      setRunning(false);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['partner-categories'] }), queryClient.invalidateQueries({ queryKey: ['business-types'] })]);
    }
  }

  if (command) return <CriticalActionDialog action="marketplace.manage" actionLabel={title}
    contextKey={JSON.stringify([target.kind, target.id, target.version, command])} onCancel={onCancel} onVerified={() => { void remove(command); }}/>;
  if (running) return null;
  return <ConfirmDialog title={title} version={target.version} currentVersion={currentVersion} canConfirm confirmKind="danger"
    onCancel={onCancel} onConfirm={async value => setCommand(value)}/>;
}
