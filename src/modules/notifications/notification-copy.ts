import { useTranslation } from 'react-i18next';
import type { StaffNotification } from '../../api/notifications';

export type Text = (en: string, sw: string) => string;

export function useCopy() {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const text: Text = (en, translation) => sw ? translation : en;
  return { sw, text };
}

const requestKind = (kind: string | undefined, text: Text) => ({
  role: text('role change', 'mabadiliko ya jukumu'), invite: text('staff invitation', 'mwaliko wa mfanyakazi'),
  account_closure: text('account closure', 'kufunga akaunti'), member: text('new user', 'mtumiaji mpya'),
} as Record<string, string>)[kind ?? ''] ?? text('access change', 'mabadiliko ya ufikiaji');

const accountKind = (kind: string | undefined, text: Text) => ({
  driver: text('Driver', 'Dereva'), partner: text('Partner', 'Mshirika'), client: text('Client', 'Mteja'),
} as Record<string, string>)[kind ?? ''] ?? text('Member', 'Mwanachama');

/** A neutral leading icon per kind, from the navigation sprite, to anchor each notification for scanning. */
export const kindIcon: Record<StaffNotification['kind'], string> = {
  'sos.raised': 'support', 'trip.dispute': 'trips', 'access.request': 'shield',
  'verification.waiting': 'doc', 'partner.approval': 'market', 'shop.review': 'market',
};

/** Words an item from its kind and non-personal context, and links to the record to work on. */
export function describe(item: StaffNotification, text: Text): { title: string; detail: string; link: string } {
  const id = encodeURIComponent(item.subject.id);
  switch (item.kind) {
    case 'sos.raised': return { title: text(`SOS raised on trip #${item.context.trip_id ?? ''}`, `SOS imeibuliwa kwenye safari #${item.context.trip_id ?? ''}`),
      detail: text('A rider or driver needs help now.', 'Abiria au dereva anahitaji msaada sasa.'), link: `/sos/${id}` };
    case 'trip.dispute': return { title: text(`Trip dispute on trip #${item.context.trip_id ?? ''}`, `Mgogoro kwenye safari #${item.context.trip_id ?? ''}`),
      detail: text('A reported problem on a trip is waiting for review.', 'Tatizo lililoripotiwa kwenye safari linasubiri ukaguzi.'), link: `/trips/${encodeURIComponent(item.context.trip_id ?? '')}` };
    case 'access.request': return { title: text('Access request awaiting approval', 'Ombi la ufikiaji linasubiri idhini'),
      detail: text(`A ${requestKind(item.context.request_kind, text)} needs a second staff member to approve it.`, `${requestKind(item.context.request_kind, text)} inahitaji mfanyakazi mwingine kuidhinisha.`), link: '/administration/access' };
    case 'verification.waiting': {
      const who = `${accountKind(item.context.account_kind, text)} ${item.context.account_id ?? ''}`.trim();
      return { title: item.urgency === 'urgent' ? text(`${who} verification waiting over 2 hours`, `Uhakiki wa ${who} unasubiri zaidi ya saa 2`)
        : text(`${who} verification waiting`, `Uhakiki wa ${who} unasubiri`),
      detail: text('Documents are waiting for review.', 'Nyaraka zinasubiri kukaguliwa.'), link: `/verification/${id}` };
    }
    case 'partner.approval': return { title: text('Partner awaiting approval', 'Mshirika anasubiri idhini'),
      detail: text('A partner listing was submitted for independent approval.', 'Uorodheshaji wa mshirika umewasilishwa kwa idhini huru.'), link: `/partners/${id}` };
    case 'shop.review': return { title: text('Merchant shop awaiting review', 'Duka linasubiri ukaguzi'),
      detail: text('A merchant registered a shop in the app.', 'Mfanyabiashara amesajili duka kwenye programu.'), link: `/partners/shops/${id}` };
  }
}

export function ago(value: string, sw: boolean, now = Date.now()): string {
  const minutes = Math.round((Date.parse(value) - now) / 60_000);
  const format = new Intl.RelativeTimeFormat(sw ? 'sw' : 'en-GB', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  return Math.abs(hours) < 48 ? format.format(hours, 'hour') : format.format(Math.round(hours / 24), 'day');
}
