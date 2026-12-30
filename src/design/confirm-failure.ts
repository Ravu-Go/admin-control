import { StaffAuthError } from '../api/staff-auth';

/** Reject a confirmed command with this when the person backs out of the password step: nothing was sent, so nothing failed. */
export class ConfirmCancelled extends Error {
  constructor() { super('Cancelled'); }
}

/** Codes that add nothing to the status, so they are left out of the reference shown to staff. */
const GENERIC = ['request_failed', 'unavailable', 'version_conflict'];

/** Why a confirmed command failed, in the reader's language. Server messages are never shown; only the status and stable code are. */
export function confirmFailure(error: unknown, sw: boolean): string | null {
  const text = (en: string, translation: string) => sw ? translation : en;
  if (!(error instanceof StaffAuthError)) return null;
  const { status, code, requestId } = error;
  if (code === 'password_reset_delivery_unconfirmed') {
    return text('The mail server did not confirm sending the reset link. The previous link, if any, was preserved. Check the audit log and mail service before resending.', 'Seva ya barua pepe haikuthibitisha kutuma kiungo. Kiungo cha awali, ikiwa kipo, kimehifadhiwa. Hakiki kumbukumbu za ukaguzi na huduma ya barua pepe kabla ya kutuma tena.') + (requestId ? ` (${text('Request', 'Ombi')} ${requestId})` : '');
  }
  if (status === 0) return text('Ravu did not get a clear answer from the server, so this may or may not have gone through. Check your connection and the current record before trying again.', 'Ravu haikupata jibu kamili kutoka kwa seva, kwa hiyo hatua hii huenda imefanyika au haijafanyika. Hakiki muunganisho na rekodi ya sasa kabla ya kujaribu tena.');
  if (status === 401 || status === 419) return text('Your session has ended. Sign in again, then repeat this action.', 'Kipindi chako kimeisha. Ingia tena, kisha rudia hatua hii.');
  const invalid = code.startsWith('invalid:') ? code.slice(8).split(',').map(field => field.replace(/[_.*]+/g, ' ').trim()).join(', ') : '';
  const reference = ` (${text('Error', 'Kosa')} ${status}${invalid || GENERIC.includes(code) ? '' : ` · ${code}`}${requestId ? ` · ${text('Request', 'Ombi')} ${requestId}` : ''})`;
  const reason = status === 403 ? text('Your access does not allow this action.', 'Ruhusa zako haziruhusu hatua hii.')
    : status === 404 ? text('This record is no longer available. Close this window and reload the page.', 'Rekodi hii haipatikani tena. Funga dirisha hili na upakie ukurasa upya.')
    : status === 409 && !GENERIC.includes(code) ? text('The current state of this record does not allow this action. Close this window, reload the page and review it.', 'Hali ya sasa ya rekodi hii hairuhusu hatua hii. Funga dirisha hili, pakia ukurasa upya na uihakiki.')
    : status === 409 ? text('This record, or something it depends on, changed since you opened it. Close this window, reload the page and review it.', 'Rekodi hii, au kitu inachotegemea, imebadilika tangu uifungue. Funga dirisha hili, pakia ukurasa upya na uihakiki.')
    : status === 422 ? invalid ? text(`The server did not accept: ${invalid}. Correct it and try again.`, `Seva haikukubali: ${invalid}. Rekebisha kisha ujaribu tena.`) : text('The server did not accept these details. Check them and try again.', 'Seva haikukubali taarifa hizi. Zikague kisha ujaribu tena.')
    : status === 429 ? text('Too many attempts. Wait a minute, then try again.', 'Umejaribu mara nyingi mno. Subiri dakika moja, kisha ujaribu tena.')
    : status >= 500 ? text('The server had a problem and did not confirm this action. Check the current record, then try again. If it continues, report the error number.', 'Seva ilipata hitilafu na haikuthibitisha hatua hii. Hakiki rekodi ya sasa, kisha ujaribu tena. Ikiendelea, ripoti namba ya kosa.')
    : null;
  return reason && reason + reference;
}
