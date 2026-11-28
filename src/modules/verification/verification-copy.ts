import { useTranslation } from 'react-i18next';
import { StaffAuthError } from '../../api/staff-auth';
export type Text = (en: string, sw: string) => string;
export function useVerificationCopy() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  return { sw, locale: sw ? 'sw-TZ' : 'en-TZ', text: ((en, translation) => sw ? translation : en) as Text };
}
export const documentLabel = (kind: string, text: Text) => ({ nida: 'NIDA', licence: text('Driving licence','Leseni ya udereva'), police_report: text('Police report','Taarifa ya polisi'), photo: text('Profile photograph','Picha ya wasifu'), insurance: text('Vehicle insurance · optional','Bima ya gari · hiari'), latra: text('LATRA licence','Leseni ya LATRA') })[kind] ?? text('Document','Hati');
export const reasonLabel = (reason: string, text: Text) => ({ low_confidence: text('Low confidence read','Uhakika mdogo wa usomaji'), name_mismatch: text('Name mismatch','Majina hayalingani'), face_inconclusive: text('Face match inconclusive','Ulinganishaji wa uso haujakamilika'), duplicate: text('Possible duplicate','Huenda ni nakala iliyotumika'), tampering: text('Possible tampering','Huenda imebadilishwa'), appeal: text('Driver appealed rejection','Dereva amekata rufaa'), automation_unavailable: text('Automatic checks unavailable','Ukaguzi wa kiotomatiki haupatikani') })[reason] ?? text('Review required','Ukaguzi unahitajika');
export const fieldLabel = (field: string, text: Text) => ({ document_number: text('Document number','Namba ya hati'), full_name: text('Full name','Jina kamili'), licence_class: text('Licence class','Daraja la leseni'), issued_on: text('Issue date','Tarehe ya kutolewa'), expires_on: text('Expiry date','Tarehe ya kuisha'), licence_expiry: text('Expiry date','Tarehe ya kuisha'), vehicle_plate: text('Vehicle registration','Usajili wa gari'), vehicle_type: text('Vehicle type','Aina ya gari') })[field] ?? text('Captured field','Taarifa iliyorekodiwa');
export function verificationError(error: unknown, text: Text) {
  if (!(error instanceof StaffAuthError)) return text('The request could not be confirmed. Reload the current record before trying again.','Ombi halijathibitishwa. Pakia rekodi ya sasa kabla ya kujaribu tena.');
  const codes: Record<string,string> = {
    field_confirmation_required: text('Check every highlighted field before approval.','Kagua kila taarifa iliyoangaziwa kabla ya kuidhinisha.'),
    licence_details_unconfirmed: text('The driver must confirm all licence details before approval.','Dereva lazima athibitishe taarifa zote za leseni kabla ya kuidhinishwa.'),
    invalid_document_expiry: text('A current, valid expiry date is required.','Tarehe halali ya kuisha inahitajika.'),
    version_conflict: text('This record has changed. Reload and review it again.','Rekodi imebadilika. Pakia tena na uikague.'),
    preview_conflict: text('This preview changed or expired. Preview the exact message again.','Muhtasari huu umebadilika au umeisha muda. Hakiki ujumbe tena.'),
    step_up_required: text('Verify your password again to view private evidence.','Thibitisha nenosiri tena ili kuona ushahidi wa faragha.'),
    disclosure_already_consumed: text('Private responses cannot be replayed. Open a new private view.','Majibu ya faragha hayawezi kurudiwa. Fungua mwonekano mpya wa faragha.'),
  };
  return codes[error.code] ?? (error.status === 403 ? text('Your permission, case ownership or private-view grant does not allow this action.','Ruhusa, umiliki wa kesi au idhini ya faragha hairuhusu hatua hii.')
    : error.status === 422 ? text('Check the entered values, document expiry and registered vehicle. Nothing was confirmed.','Kagua taarifa ulizoingiza, muda wa hati na gari lililosajiliwa. Hakuna kilichothibitishwa.')
    : error.status === 429 ? text('Too many requests. Wait briefly before trying again.','Maombi ni mengi. Subiri kidogo kabla ya kujaribu tena.')
    : text('The outcome could not be confirmed. Reload before retrying.','Matokeo hayajathibitishwa. Pakia tena kabla ya kujaribu tena.'));
}
export const rejectionReasons = ['expiry_unreadable','missing_corners','expired','profile_mismatch','duplicate','vehicle_mismatch','other'] as const;
export type RejectionReason = typeof rejectionReasons[number];
export function rejectionLabel(reason: RejectionReason, text: Text) {
  return ({ expiry_unreadable: text('Expiry date cannot be read','Tarehe ya kuisha haisomeki'), missing_corners: text('All four corners are not visible','Pembe zote nne hazionekani'), expired: text('Document has expired','Hati imeisha muda'), profile_mismatch: text('Details do not match profile','Taarifa hazilingani na wasifu'), duplicate: text('Document used on another account','Hati imetumika katika akaunti nyingine'), vehicle_mismatch: text('LATRA vehicle does not match','Gari la LATRA halilingani'), other: text('Other · specific explanation required','Nyingine · maelezo maalum yanahitajika') })[reason];
}
/** Draft suggestions. The reviewer edits and explicitly reviews both languages before a server preview. */
export function suggestedCopy(reason: RejectionReason) {
  const copy = {
    expiry_unreadable: { en: 'Your document needs a clearer photo. The expiry date is blurred. Retake it in good light. If you disagree, ask support for a human review.', sw: 'Hati yako inahitaji picha iliyo wazi zaidi. Tarehe ya kuisha haionekani vizuri. Piga picha tena kwenye mwanga mzuri. Ukipinga, omba msaada wa mtu kukagua.' },
    missing_corners: { en: 'Please retake your document with all four corners visible. Keep the text clear. If you disagree, ask support for a human review.', sw: 'Tafadhali piga picha ya hati tena, pembe zote nne zionekane. Maandishi yawe wazi. Ukipinga, omba msaada wa mtu kukagua.' },
    expired: { en: 'Your document has expired. Upload a current document to continue verification. If you disagree, ask support for a human review.', sw: 'Hati yako imeisha muda. Pakia hati halali ili kuendelea na uthibitishaji. Ukipinga, omba msaada wa mtu kukagua.' },
    profile_mismatch: { en: 'The document details do not match your profile. Check the details and submit the correct document. If you disagree, ask support for a human review.', sw: 'Taarifa za hati hazilingani na wasifu wako. Kagua taarifa na uwasilishe hati sahihi. Ukipinga, omba msaada wa mtu kukagua.' },
    duplicate: { en: 'This document appears on another account and needs a human check. Contact support before submitting again. If you disagree, you can appeal.', sw: 'Hati hii inaonekana kwenye akaunti nyingine na inahitaji ukaguzi wa mtu. Wasiliana na msaada kabla ya kutuma tena. Ukipinga, unaweza kukata rufaa.' },
    vehicle_mismatch: { en: 'This LATRA licence does not match your registered vehicle. It cannot be transferred. Submit the LATRA licence issued for this vehicle. You can ask support to review.', sw: 'Leseni hii ya LATRA hailingani na gari lako lililosajiliwa. Haiwezi kuhamishwa. Wasilisha leseni ya LATRA iliyotolewa kwa gari hili. Unaweza kuomba msaada kukagua.' },
    other: { en: '', sw: '' },
  };
  return copy[reason];
}
