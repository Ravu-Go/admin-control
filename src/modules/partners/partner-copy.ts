import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';

export type Text = (en: string, sw: string) => string;

export function useCopy() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text: Text = (en, translation) => sw ? translation : en;
  return { sw, text };
}

/** Clear the console session when the API reports it expired. */
export function useExpiry(error: unknown) {
  const { clear } = useStaffSession();
  useEffect(() => { if (error instanceof StaffAuthError && [401, 419].includes(error.status)) clear(); }, [error, clear]);
}

export function statusLabel(status: string, text: Text): string {
  const labels: Record<string, string> = {
    draft: text('Draft', 'Rasimu'), pending: text('Under review', 'Inakaguliwa'), approved: text('Approved', 'Imeidhinishwa'),
    published: text('Active', 'Hai'), suspended: text('Disabled', 'Imezimwa'), rejected: text('Rejected', 'Imekataliwa'), archived: text('Archived', 'Imehifadhiwa'),
  };
  return labels[status] ?? text('Unavailable', 'Haipatikani');
}

/** Partners are deleted by archiving, so their archived state reads as Deleted. */
export function partnerStatusLabel(status: string, text: Text): string {
  return status === 'archived' ? text('Deleted', 'Imefutwa') : statusLabel(status, text);
}

export function statusTone(status: string): 'success' | 'pending' | 'danger' | 'neutral' {
  return ['published', 'approved'].includes(status) ? 'success' : status === 'pending' ? 'pending' : ['suspended', 'rejected'].includes(status) ? 'danger' : 'neutral';
}

/** The API explains blockers in English; show the Swahili equivalent for known ones. */
export function blockerLabel(blocker: string, text: Text): string {
  const known: Record<string, string> = {
    'Add the business TIN before approval.': 'Ongeza TIN ya biashara kabla ya kuidhinisha.',
    'Add the business licence number and expiry date before approval.': 'Ongeza namba ya leseni ya biashara na tarehe ya kuisha kabla ya kuidhinisha.',
    'The business licence has expired; record the renewed licence before approval.': 'Leseni ya biashara imeisha muda; weka leseni iliyohuishwa kabla ya kuidhinisha.',
    'Upload the business licence document before approval.': 'Pakia hati ya leseni ya biashara kabla ya kuidhinisha.',
    'Verify the partner contact.': 'Thibitisha mawasiliano ya mshirika.',
    'Verify the partner address.': 'Thibitisha anwani ya mshirika.',
    'Attach member consent evidence.': 'Ambatisha ushahidi wa ridhaa ya mwanachama.',
    'Approve the English copy.': 'Idhinisha maandishi ya Kiingereza.',
    'Approve the Swahili copy.': 'Idhinisha maandishi ya Kiswahili.',
    'Submit and get independent approval.': 'Wasilisha na upate idhini huru.',
    'The merchant has not confirmed listing consent.': 'Mfanyabiashara hajathibitisha ridhaa ya kuorodheshwa.',
    'Approval requires an active merchant owner.': 'Kuidhinisha kunahitaji mmiliki hai wa biashara.',
  };
  return known[blocker] ? text(blocker, known[blocker]) : blocker;
}

/** Map API error codes to staff-facing guidance. Raw server messages are never shown. */
export function failureMessage(failure: unknown, text: Text): string {
  if (!(failure instanceof StaffAuthError)) return text('The outcome could not be confirmed. Reload before trying again.', 'Matokeo hayajathibitishwa. Pakia tena kabla ya kujaribu.');
  const known: Record<string, string> = {
    testing_approval_unavailable: text('Testing approval is only for a Super Administrator on staging.', 'Idhini ya majaribio ni ya Msimamizi Mkuu kwenye staging pekee.'),
    version_conflict: text('This record changed since it was opened. Reload it before continuing.', 'Rekodi imebadilika tangu ilipofunguliwa. Ipakie tena kabla ya kuendelea.'),
    independent_review_required: text('Another staff member must review copy you last edited.', 'Mfanyakazi mwingine lazima akague maandishi uliyohariri mwisho.'),
    independent_approval_required: text('A different staff member must review a partner you submitted.', 'Mfanyakazi mwingine lazima akague mshirika uliyemwasilisha.'),
    approval_request_changed: text('The submitted record changed. Reload before reviewing.', 'Rekodi iliyowasilishwa imebadilika. Pakia tena kabla ya kukagua.'),
    copy_changed: text('The copy changed since it was opened. Reload before reviewing.', 'Maandishi yamebadilika. Pakia tena kabla ya kukagua.'),
    partner_incomplete: text('Complete TIN, licence, licence document and both copy languages before submitting.', 'Kamilisha TIN, leseni, hati ya leseni na lugha zote mbili kabla ya kuwasilisha.'),
    partner_not_draft: text('Only a draft partner can be submitted.', 'Mshirika wa rasimu pekee ndiye anaweza kuwasilishwa.'),
    partner_publication_blocked: text('Publishing is still blocked. Resolve the listing controls first.', 'Kuchapisha bado kumezuiwa. Tatua masharti ya uorodheshaji kwanza.'),
    shop_approval_blocked: text('Approval is blocked until the shop registration is complete.', 'Kuidhinisha kumezuiwa hadi usajili wa duka ukamilike.'),
    location_primary_conflict: text('Mark exactly one location as primary.', 'Chagua eneo moja tu kuwa kuu.'),
    partner_archived: text('This partner was deleted. Reinstate it before making changes.', 'Mshirika huyu amefutwa. Mrejeshe kabla ya kufanya mabadiliko.'),
    partner_already_suspended: text('This partner is already disabled.', 'Mshirika huyu tayari amezimwa.'),
    partner_not_disabled: text('Only a disabled or deleted partner can be reinstated.', 'Mshirika aliyezimwa au kufutwa pekee ndiye anaweza kurejeshwa.'),
    partner_not_deleted: text('Delete this partner first. Only a deleted partner can be deleted permanently.', 'Futa mshirika huyu kwanza. Mshirika aliyefutwa pekee ndiye anaweza kufutwa kabisa.'),
    partner_in_use: text('This partner has offers, offer drafts or offer requests, so it cannot be deleted permanently. It stays deleted and can be restored.', 'Mshirika huyu ana ofa, rasimu za ofa au maombi ya ofa, kwa hiyo hawezi kufutwa kabisa. Anabaki amefutwa na anaweza kurejeshwa.'),
    deleted_partners_changed: text('The list of deleted partners changed since you opened it, so nothing was deleted. Check it and try again.', 'Orodha ya washirika waliofutwa imebadilika tangu uifungue, kwa hiyo hakuna aliyefutwa. Ikague na ujaribu tena.'),
    category_exists: text('A business type with this name already exists. Choose it from the list.', 'Aina ya biashara yenye jina hili tayari ipo. Ichague kutoka kwenye orodha.'),
    business_type_exists: text('A category with this name already exists.', 'Kundi lenye jina hili tayari lipo.'),
    disclosure_already_consumed: text('That document request was already used. Open the document again.', 'Ombi hilo la hati limeshatumika. Fungua hati tena.'),
  };
  if (failure.status === 403) return text('Your permissions do not allow this action.', 'Ruhusa zako haziruhusu hatua hii.');
  if (failure.status === 422 && !known[failure.code]) return text('Some details are missing or invalid. Check the highlighted fields and try again.', 'Baadhi ya taarifa hazipo au si sahihi. Kagua sehemu zilizoonyeshwa na ujaribu tena.');
  return known[failure.code] ?? text('The outcome could not be confirmed. Reload before trying again.', 'Matokeo hayajathibitishwa. Pakia tena kabla ya kujaribu.');
}

export const eatDate = (value: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' }).format(new Date(value));
