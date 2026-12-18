import type { Referral } from '../../api/referrals';
import { useTranslation } from 'react-i18next';

type Evidence = NonNullable<Referral['qualification']>;

const rules: Record<Evidence['rule'], [string, string]> = {
  first_completed_ride: ['First completed trip', 'Safari ya kwanza iliyokamilika'],
  first_membership_payment: ['First membership payment', 'Malipo ya kwanza ya uanachama'],
};
const reasons: Record<Evidence['review_reasons'][number], [string, string]> = {
  referrer_was_trip_counterpart: ['The referrer was the other person on this trip.', 'Mwalikaji ndiye alikuwa mtu mwingine kwenye safari hii.'],
  participant_not_active: ['The referrer or invitee account is not active.', 'Akaunti ya mwalikaji au mwalikwa haiko hai.'],
};

/** What the invitee did that met (or nearly met) the approved programme rule. Qualification never issues a reward. */
export function QualificationNote({ qualification }: { qualification: Referral['qualification'] }) {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw'), locale = sw ? 'sw-TZ' : 'en-TZ', text = (en: string, swText: string) => sw ? swText : en;
  if (!qualification) {
    return <>{text('Waiting for the invitee\u2019s first qualifying activity under approved programme rules. No reward value is promised.', 'Inasubiri shughuli ya kwanza ya mwalikwa inayostahiki chini ya kanuni za mpango zilizoidhinishwa. Hakuna thamani ya zawadi iliyoahidiwa.')}</>;
  }
  const when = (value: string) => `${new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))} EAT`;
  const [ruleEn, ruleSw] = rules[qualification.rule];
  return <div className="referral-qualification">
    <p><strong>{qualification.qualified_at ? text('Qualified', 'Imestahiki') : text('Held for review', 'Imesimamishwa kwa ukaguzi')}</strong>{' · '}{text(ruleEn, ruleSw)}{' · '}<span className="referral-qualification-ref">{qualification.evidence_id}</span></p>
    <p><time dateTime={qualification.occurred_at}>{when(qualification.occurred_at)}</time></p>
    {qualification.review_reasons.length > 0 && <ul>{qualification.review_reasons.map(reason => <li key={reason}>{text(...reasons[reason])}</li>)}</ul>}
    {!qualification.qualified_at && <p>{text('A reviewer can confirm qualification below. A different reviewer must approve it.', 'Mkaguzi anaweza kuthibitisha ustahiki hapa chini. Mkaguzi mwingine lazima aidhinishe.')}</p>}
  </div>;
}
