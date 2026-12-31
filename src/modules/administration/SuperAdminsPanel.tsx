import { ActionToast } from '../../design/ActionToast';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslation } from 'react-i18next';
import { loadSuperAdministrators, removeSuperAdministrator, type SuperAdministrator } from '../../api/staff-admin';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { DataTable } from '../../design/DataTable';
import { Button, ConfirmDialog, Panel, StatusBadge } from '../../design/components';
import { RowActions } from '../../design/RowActions';

type Props = { authorize: (context: string, run: () => Promise<void>) => Promise<void>; onPasswordReset?: ((user: SuperAdministrator) => void) | undefined };
type Removal = { record: SuperAdministrator; outcome: 'demote' | 'delete' };

/** Super administrators only: list everyone with the role, remove the role from another one, or delete their account. */
export function SuperAdminsPanel({ authorize, onPasswordReset }: Props) {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text = (en: string, translation: string) => sw ? translation : en;
  const { clear } = useStaffSession();
  const client = useQueryClient();
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [notice, setNotice] = useState('');
  const admins = useQuery({ queryKey: ['staff-management', 'super-administrators'], queryFn: ({ signal }) => loadSuperAdministrators(signal), retry: false });
  const expired = admins.error instanceof StaffAuthError && [401, 419].includes(admins.error.status);
  useEffect(() => { if (expired) clear(); }, [expired, clear]);
  const rows = admins.data ?? [];
  const blocked = (record: SuperAdministrator) => record.is_self ? text('You cannot remove yourself', 'Huwezi kujiondoa mwenyewe')
    : !record.removable ? text('The last active super admin stays', 'Msimamizi mkuu wa mwisho anabaki') : undefined;
  const columns: ColumnDef<SuperAdministrator>[] = [
    { accessorKey: 'display_name', header: text('Super admin', 'Msimamizi mkuu'), cell: ({ row }) => <><strong>{row.original.display_name}{row.original.is_self ? ` · ${text('You', 'Wewe')}` : ''}</strong><small>{row.original.email_masked}</small></> },
    { accessorKey: 'status', header: text('Access', 'Ufikiaji'), cell: ({ row }) => <StatusBadge status={row.original.status === 'active' ? 'success' : 'danger'} label={row.original.status === 'active' ? text('Active', 'Hai') : text('Suspended', 'Imesitishwa')}/> },
    { accessorKey: 'mfa_enrolled', header: text('MFA', 'MFA'), cell: ({ row }) => row.original.mfa_enrolled ? text('Enrolled', 'Imesajiliwa') : text('Enrollment required', 'Usajili unahitajika') },
    { id: 'actions', header: text('Actions', 'Vitendo'), cell: ({ row }) => {
      const reason = blocked(row.original);
      return reason ? <span>{reason}</span> : <RowActions moreLabel={text('More actions', 'Vitendo zaidi')} subject={row.original.display_name} more={[
        { label: text('Send password reset link…', 'Tuma kiungo cha nenosiri jipya…'), icon: 'send', hidden: !onPasswordReset || row.original.status !== 'active', onClick: () => { setNotice(''); onPasswordReset?.(row.original); } },
        { label: text('Remove super admin role…', 'Ondoa jukumu la msimamizi mkuu…'), icon: 'shield', onClick: () => { setNotice(''); setRemoval({ record: row.original, outcome: 'demote' }); } },
        { label: text('Delete account…', 'Futa akaunti…'), icon: 'trash', danger: true, onClick: () => { setNotice(''); setRemoval({ record: row.original, outcome: 'delete' }); } },
      ]}/>;
    } },
  ];
  return <><Panel title={text('Super admins', 'Wasimamizi wakuu')} info={<>
      <p>{text('Removing the role keeps the person as staff with no role. They lose console access until you give them a role in Staff.', 'Kuondoa jukumu kunamwacha mtu kama mtumishi bila jukumu. Anapoteza ufikiaji hadi umpe jukumu kwenye Watumishi.')}</p>
      <p>{text('Deleting closes and archives the account. Its history and the audit log are kept.', 'Kufuta hufunga na kuhifadhi akaunti kwenye kumbukumbu. Historia yake na kumbukumbu za ukaguzi huhifadhiwa.')}</p>
      <p>{text('You cannot remove yourself, and the last active super admin always stays.', 'Huwezi kujiondoa mwenyewe, na msimamizi mkuu wa mwisho hubaki daima.')}</p>
    </>}>
    {notice && <ActionToast message={notice}/>}
    {admins.error ? <div role="alert"><p>{admins.error instanceof StaffAuthError && admins.error.status === 403 ? text('Only a super admin can manage super admins.', 'Ni msimamizi mkuu pekee anayeweza kusimamia wasimamizi wakuu.') : text('Super admins could not be loaded. Try again; if it continues, the API may need its latest update.', 'Wasimamizi wakuu hawakupakiwa. Jaribu tena; ikiendelea, API inaweza kuhitaji sasisho lake la hivi karibuni.')}</p><Button kind="secondary" onClick={() => void admins.refetch()}>{text('Try again', 'Jaribu tena')}</Button></div>
      : <DataTable rows={rows} columns={columns} externalPagination filterable={false} loading={admins.isPending} previousTimestamp={null}/>}
  </Panel>
    {removal && <ConfirmDialog key={`${removal.record.id}-${removal.outcome}`} confirmKind="danger"
      title={`${removal.outcome === 'delete' ? text('Delete super admin account · archived, history kept', 'Futa akaunti ya msimamizi mkuu · itahifadhiwa, historia itabaki') : text('Remove super admin role', 'Ondoa jukumu la msimamizi mkuu')}: ${removal.record.display_name}`}
      version={removal.record.version} currentVersion={rows.find(row => row.id === removal.record.id)?.version ?? -1} canConfirm={removal.record.removable} onCancel={() => setRemoval(null)} onConfirm={async confirmation => {
        try {
          await authorize(JSON.stringify(['super-administrator', removal.record.id, removal.outcome, confirmation.version, confirmation.idempotencyKey]), () => removeSuperAdministrator(removal.record, removal.outcome, confirmation.reason, confirmation.idempotencyKey));
          setRemoval(null);
          setNotice(removal.outcome === 'delete' ? text('Super admin account deleted. Its history is kept.', 'Akaunti ya msimamizi mkuu imefutwa. Historia yake imehifadhiwa.') : text('Super admin role removed. Give them a role in Staff if they still need access.', 'Jukumu la msimamizi mkuu limeondolewa. Mpe jukumu kwenye Watumishi kama bado anahitaji ufikiaji.'));
        } catch (error) {
          if (error instanceof StaffAuthError && error.status === 409) setRemoval(null);
          throw error;
        } finally {
          void client.invalidateQueries({ queryKey: ['staff-management'] });
        }
      }}/>}
  </>;
}
