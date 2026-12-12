import { useRef, useState } from 'react';
import { CriticalActionDialog } from '../../app/CriticalActionDialog';
import { StaffAuthError } from '../../api/staff-auth';
import { Button, ConfirmDialog, InfoTip, Panel, type ConfirmedCommand } from '../../design/components';
import { useCopy, type Text } from './partner-copy';

/** Say why an offer action stopped, in plain words, instead of one message for every failure. */
export function offerActionFailure(error: unknown, text: Text): string {
  const status = error instanceof StaffAuthError ? error.status : 0; const code = error instanceof StaffAuthError ? error.code : 'stale';
  if (code === 'stale') return text('This record changed while you were confirming. Reload it, then try again.', 'Rekodi hii ilibadilika ulipokuwa ukithibitisha. Ipakie upya, kisha ujaribu tena.');
  if (code === 'discount_code_taken') return text('Another offer already uses this discount code. Turn the request into a proposal and give it a new code.', 'Ofa nyingine tayari inatumia msimbo huu wa punguzo. Badilisha ombi kuwa pendekezo na uweke msimbo mpya.');
  if (code === 'offer_already_listed') return text('The partner already listed this offer, so there is nothing to publish. Reload to see it in the offers table, added by the partner.', 'Mshirika tayari ameorodhesha ofa hii, hivyo hakuna cha kuchapisha. Pakia upya kuiona kwenye jedwali la ofa, imeongezwa na mshirika.');
  if (code === 'version_conflict') return text('The request or this partner’s profile changed since the page loaded. Reload, then try again.', 'Ombi au wasifu wa mshirika ulibadilika tangu ukurasa ulipopakiwa. Pakia upya, kisha ujaribu tena.');
  if (code === 'step_up_required' || status === 401 || status === 419) return text('Your password check expired before the action reached the server. Verify again.', 'Uhakiki wa nenosiri uliisha kabla hatua haijafika kwenye seva. Thibitisha tena.');
  if (status === 403) return text('Your current access does not allow this action. Reload to check your permissions.', 'Ruhusa zako za sasa haziruhusu hatua hii. Pakia upya kukagua ruhusa.');
  if (status === 409) return text('This request was already handled, or its shop is linked to another partner. Reload to see its current state.', 'Ombi hili tayari limeshughulikiwa, au duka lake limeunganishwa na mshirika mwingine. Pakia upya kuona hali yake.');
  if (code.startsWith('invalid:') && code.includes('discount_code')) return text('Another offer already uses this discount code. Turn the request into a proposal and give it a new code.', 'Ofa nyingine tayari inatumia msimbo huu wa punguzo. Badilisha ombi kuwa pendekezo na uweke msimbo mpya.');
  if (code.startsWith('invalid:')) return text(`The server refused these details: ${code.slice(8).replaceAll(',', ', ')}. Reload the page and try again.`, `Seva ilikataa taarifa hizi: ${code.slice(8).replaceAll(',', ', ')}. Pakia upya ukurasa na ujaribu tena.`);
  if (status === 422) return text('The server did not accept these details. Reload the page and try again; if it keeps failing, the server may not have the latest update yet.', 'Seva haikukubali taarifa hizi. Pakia upya ukurasa na ujaribu tena; ikiendelea, huenda seva bado haina sasisho jipya.');
  if (status >= 500) return text('The server hit an error and nothing was saved. Try again in a moment.', 'Seva ilipata hitilafu na hakuna kilichohifadhiwa. Jaribu tena baada ya muda mfupi.');
  return text('No clear answer came back from the server. Reload to check whether it went through before trying again.', 'Hakuna jibu wazi kutoka kwa seva. Pakia upya kukagua kama imefanikiwa kabla ya kujaribu tena.');
}

/**
 * A confirmed, step-up protected offer action: a reason + confirmation dialog, then a fresh password
 * check, then execute. Shared by the governed proposal view and the offers list (pausing a live offer).
 */
export function ProtectedOfferAction({ title, permission, contextKey, version, currentVersion, valid, onCancel, execute, reasonOptional = false, danger = false }: {
  title: string; permission: 'marketplace.manage' | 'marketplace.approve'; contextKey: string; version: number; currentVersion: number;
  valid: boolean; onCancel: () => void; execute: (command: ConfirmedCommand) => Promise<void>; reasonOptional?: boolean; danger?: boolean;
}) {
  const { text } = useCopy(); const [command, setCommand] = useState<ConfirmedCommand | null>(null); const [failed, setFailed] = useState<unknown>(null); const inFlight = useRef(false);
  if (failed !== null) return <Panel title={text('Action not completed', 'Hatua haikukamilika')}><p role="alert">{offerActionFailure(failed, text)}</p>
    <p className="hint">{text('Retrying needs a fresh password check.', 'Kujaribu tena kunahitaji uhakiki mpya wa nenosiri.')}{failed instanceof StaffAuthError && <InfoTip label={text('Technical details', 'Maelezo ya kiufundi')}>{`${failed.status || '—'} · ${failed.code}`}</InfoTip>}</p>
    <div className="offer-actions"><Button disabled={!valid || version !== currentVersion} onClick={() => setFailed(null)}>{text('Verify and retry', 'Thibitisha na ujaribu tena')}</Button><Button kind="secondary" onClick={onCancel}>{text('Close', 'Funga')}</Button></div></Panel>;
  if (command) return <CriticalActionDialog action={permission} actionLabel={title} contextKey={contextKey} onCancel={onCancel} onVerified={() => { if (inFlight.current) return; if (!valid || version !== currentVersion) { setFailed(new StaffAuthError(409, 'stale')); return; } inFlight.current = true; void execute(command).catch((error: unknown) => setFailed(error ?? new StaffAuthError(0, 'unavailable'))).finally(() => { inFlight.current = false; }); }}/>;
  return <ConfirmDialog title={title} confirmKind={danger ? 'danger' : 'primary'} reasonOptional={reasonOptional} version={version} currentVersion={currentVersion} canConfirm={valid} onCancel={onCancel} onConfirm={async value => setCommand(value)}/>;
}
