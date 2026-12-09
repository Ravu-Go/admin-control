import { useTranslation } from 'react-i18next';
import type { ReportKind } from '../../api/reports';

type Pair = [string, string];
export type MetricFormat = 'ratio' | 'amount' | 'count' | 'policy';
export type MetricCopy = { label: Pair; unit?: Pair; format: MetricFormat; icon: string; detail?: (n: string, d: string) => Pair };

export function useReportCopy() {
  const { i18n } = useTranslation();
  const sw = i18n.language === 'sw';
  return { sw, locale: sw ? 'sw-TZ' : 'en-TZ', text: (en: string, swahili: string) => (sw ? swahili : en), pick: (pair: Pair) => (sw ? pair[1] : pair[0]) };
}

export const TABS: Record<ReportKind, Pair> = {
  verification: ['Verification', 'Uthibitishaji'], trips: ['Trips & earnings', 'Safari na mapato'],
  memberships: ['Memberships', 'Uanachama'], ecosystem: ['Ecosystem value', 'Thamani ya mfumo'],
};

/** Cards in A21 order; metrics not listed here (approvals) are shown elsewhere on the view. */
export const METRICS: Record<ReportKind, Record<string, MetricCopy>> = {
  verification: {
    automatic_clearance: { label: ['Automatic clearance', 'Uidhinishaji wa kiotomatiki'], unit: ['submissions', 'mawasilisho'], format: 'ratio', icon: 'check' },
    escalations: { label: ['Escalations', 'Zilizopelekwa kwa mkaguzi'], unit: ['submissions', 'mawasilisho'], format: 'ratio', icon: 'alert' },
    reviewer_overturn: { label: ['Reviewer overturn rate', 'Kiwango cha kubatilishwa'], unit: ['auto-decisions reviewed', 'maamuzi ya kiotomatiki yaliyokaguliwa'], format: 'ratio', icon: 'compare' },
  },
  trips: {
    completion: { label: ['Completed trips', 'Safari zilizokamilika'], unit: ['requested trips', 'safari zilizoombwa'], format: 'ratio', icon: 'trips' },
    cancellations: { label: ['Cancellations', 'Zilizoghairiwa'], unit: ['requested trips', 'safari zilizoombwa'], format: 'ratio', icon: 'close' },
    driver_earnings: { label: ['Driver earnings', 'Mapato ya madereva'], format: 'amount', icon: 'wallet', detail: n => [`${n} completed trips · drivers keep the full fare`, `Safari ${n} zilizokamilika · madereva hupata nauli yote`] },
    commission: { label: ['Ravu trip commission', 'Kamisheni ya safari ya Ravu'], format: 'policy', icon: 'chart', detail: (_n, d) => [`Platform policy · ${d} completed trips`, `Sera ya jukwaa · safari ${d} zilizokamilika`] },
  },
  memberships: {
    settled_payments: { label: ['Settled payments', 'Malipo yaliyokamilika'], unit: ['payment attempts', 'majaribio ya malipo'], format: 'ratio', icon: 'check' },
    membership_receipts: { label: ['Membership receipts', 'Mapato ya uanachama'], format: 'amount', icon: 'wallet', detail: n => [`${n} settled payments`, `Malipo ${n} yaliyokamilika`] },
    refunds: { label: ['Refunds', 'Marejesho'], unit: ['settled payments', 'malipo yaliyokamilika'], format: 'ratio', icon: 'compare' },
  },
  ecosystem: {
    confirmed_redemptions: { label: ['Confirmed redemptions', 'Matumizi yaliyothibitishwa'], unit: ['redemptions', 'matumizi'], format: 'ratio', icon: 'market' },
    member_savings: { label: ['Member savings', 'Akiba ya wanachama'], format: 'amount', icon: 'gift', detail: n => [`${n} confirmed redemptions`, `Matumizi ${n} yaliyothibitishwa`] },
    reward_credits: { label: ['Referral reward credits', 'Zawadi za mwaliko'], format: 'amount', icon: 'gift', detail: n => [`${n} reward credits`, `Zawadi ${n}`] },
    service_requests: { label: ['Service requests', 'Maombi ya huduma'], format: 'count', icon: 'support', detail: () => ['Requests created in the period', 'Maombi yaliyoundwa katika kipindi'] },
  },
};

export const TREND: Record<ReportKind, { title: Pair; description: Pair }> = {
  verification: { title: ['Approval rate · daily trend', 'Kiwango cha uidhinishaji · kila siku'], description: ['Manual decisions approved per EAT day, in percent', 'Maamuzi yaliyoidhinishwa kila siku (EAT), kwa asilimia'] },
  trips: { title: ['Completed trips · daily trend', 'Safari zilizokamilika · kila siku'], description: ['Trips completed per EAT calendar day', 'Safari zilizokamilika kila siku ya kalenda (EAT)'] },
  memberships: { title: ['Membership receipts · daily trend', 'Mapato ya uanachama · kila siku'], description: ['Settled receipts per EAT day · TZS', 'Malipo yaliyokamilika kila siku (EAT) · TZS'] },
  ecosystem: { title: ['Member savings · daily trend', 'Akiba ya wanachama · kila siku'], description: ['Confirmed partner savings per EAT day · TZS', 'Akiba iliyothibitishwa kwa washirika kila siku (EAT) · TZS'] },
};

export const BREAKDOWN: Record<ReportKind, Pair> = {
  verification: ['Escalations by reason', 'Zilizopelekwa kwa sababu'], trips: ['Trip requests by outcome', 'Maombi ya safari kwa matokeo'],
  memberships: ['Settled payments by plan', 'Malipo yaliyokamilika kwa mpango'], ecosystem: ['Service requests by status', 'Maombi ya huduma kwa hali'],
};

export const TABLE: Record<ReportKind, { title: Pair; first: Pair; columns: Record<string, Pair>; caption?: Pair }> = {
  verification: { title: ['By document type', 'Kwa aina ya hati'], first: ['Type', 'Aina'],
    columns: { automatic: ['Auto / submitted', 'Kiotomatiki / zilizowasilishwa'], escalated: ['Escalated', 'Zilizopelekwa'], approved: ['Approved / submitted', 'Zilizoidhinishwa / zilizowasilishwa'], rejected: ['Rejected', 'Zilizokataliwa'] },
    caption: ['Overturn denominator is reviewed automatic decisions, not all submissions. Automatic verification is not connected, so automatic figures show “—” with their denominators. Optional insurance is separate.',
      'Kigawanyo cha kubatilishwa ni maamuzi ya kiotomatiki yaliyokaguliwa, si mawasilisho yote. Uthibitishaji wa kiotomatiki haujaunganishwa, hivyo takwimu zake zinaonyesha “—” pamoja na vigawanyo. Bima ya hiari ni tofauti.'] },
  trips: { title: ['By vehicle type', 'Kwa aina ya chombo'], first: ['Vehicle', 'Chombo'],
    columns: { requested: ['Requested', 'Zilizoombwa'], completed: ['Completed / requested', 'Zilizokamilika / zilizoombwa'], driver_earnings: ['Driver earnings', 'Mapato ya madereva'] },
    caption: ['Drivers keep the full fare; Ravu takes no trip commission. Vehicle type and area come from the tariff that priced each trip.', 'Madereva hupata nauli yote; Ravu haichukui kamisheni ya safari. Aina ya chombo na eneo hutokana na nauli iliyopangwa kwa kila safari.'] },
  memberships: { title: ['By plan', 'Kwa mpango'], first: ['Plan', 'Mpango'],
    columns: { settled: ['Settled', 'Yaliyokamilika'], receipts: ['Receipts', 'Mapato'], refunded: ['Refunded / settled', 'Yaliyorejeshwa / yaliyokamilika'] },
    caption: ['Settled receipts by settlement date (EAT) and the operating area recorded on each payment.', 'Mapato kwa tarehe ya kukamilika (EAT) na eneo lililorekodiwa kwenye kila malipo.'] },
  ecosystem: { title: ['Referral rewards', 'Zawadi za mwaliko'], first: ['Entry', 'Kipengele'],
    columns: { entries: ['Entries', 'Idadi'], amount: ['Amount', 'Kiasi'] },
    caption: ['Credits and reversals are recorded separately; rewards are counts and amounts, not a cash balance.', 'Zawadi na marejesho hurekodiwa tofauti; ni idadi na kiasi, si salio la fedha.'] },
};

/** Labels for breakdown and row keys; unknown keys fall back to readable text. */
export const LABELS: Record<string, Pair> = {
  automation_unavailable: ['Automation unavailable', 'Uthibitishaji wa kiotomatiki haupo'], low_confidence: ['Low confidence', 'Uhakika mdogo'], name_mismatch: ['Name mismatch', 'Jina halilingani'],
  face_inconclusive: ['Face inconclusive', 'Uso haueleweki'], duplicate: ['Duplicate', 'Nakala'], possible_tampering: ['Possible tampering', 'Huenda imebadilishwa'], driver_appeal: ['Driver appeal', 'Rufaa ya dereva'],
  profile_mismatch: ['Profile mismatch', 'Wasifu haulingani'], expired: ['Expired', 'Imeisha muda'], expiry_unreadable: ['Expiry unreadable', 'Tarehe ya mwisho haisomeki'], missing_corners: ['Missing corners', 'Pembe hazionekani'],
  completed: ['Completed', 'Zilizokamilika'], cancelled: ['Cancelled', 'Zilizoghairiwa'], in_progress: ['In progress', 'Zinaendelea'],
  nida: ['National ID', 'Kitambulisho cha Taifa'], licence: ['Driving licence', 'Leseni ya udereva'], police_report: ['Police report', 'Ripoti ya polisi'], photo: ['Profile photograph', 'Picha ya wasifu'], latra_licence: ['LATRA licence', 'Leseni ya LATRA'],
  motorcycle: ['Boda boda', 'Bodaboda'], tuktuk: ['Bajaji', 'Bajaji'], car: ['Taxi', 'Teksi'], private_car: ['Private car', 'Gari binafsi'],
  credit: ['Credits', 'Zawadi'], reversal: ['Reversals', 'Marejesho'],
  requested: ['Requested', 'Imeombwa'], quoted: ['Quoted', 'Bei imetolewa'], accepted: ['Accepted', 'Imekubaliwa'], closed: ['Closed', 'Imefungwa'], disputed: ['Disputed', 'Ina mgogoro'],
};

export function labelOf(key: string, pick: (pair: Pair) => string): string {
  const known = LABELS[key];
  if (known) return pick(known);
  const readable = key.replace(/[_-]+/g, ' ').trim();
  return /^[A-Z0-9-]+$/.test(key) ? key : readable.charAt(0).toUpperCase() + readable.slice(1);
}
