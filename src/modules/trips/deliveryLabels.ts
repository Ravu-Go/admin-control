import type { Delivery, DeliveryAction, DeliveryCash } from '../../api/deliveries';

export type Text = (en: string, sw: string) => string;
type Tone = 'success' | 'pending' | 'danger' | 'neutral';

export function deliveryStatus(status: Delivery['status'], text: Text): { label: string; tone: Tone } {
  switch (status) {
    case 'searching': return { label: text('Finding a driver', 'Inatafuta dereva'), tone: 'pending' };
    case 'accepted': return { label: text('Driver going to shop', 'Dereva anaenda dukani'), tone: 'pending' };
    case 'at_shop': return { label: text('Driver at shop', 'Dereva yuko dukani'), tone: 'pending' };
    case 'out': return { label: text('On the way to client', 'Inaelekea kwa mteja'), tone: 'pending' };
    case 'at_client': return { label: text('Driver with client', 'Dereva yuko kwa mteja'), tone: 'pending' };
    case 'delivered': return { label: text('Delivered', 'Imefikishwa'), tone: 'success' };
    case 'returning': return { label: text('Going back to shop', 'Inarudishwa dukani'), tone: 'danger' };
    case 'returned': return { label: text('Not delivered', 'Haikufikishwa'), tone: 'danger' };
    case 'cancelled': return { label: text('Cancelled', 'Imeghairiwa'), tone: 'neutral' };
    case 'expired': return { label: text('No driver found', 'Dereva hakupatikana'), tone: 'danger' };
  }
}
export function returnReason(reason: NonNullable<Delivery['return_reason']>, text: Text): string {
  return {
    client_absent: text('The client was not there', 'Mteja hakuwepo'),
    client_refused: text('The client refused the order', 'Mteja alikataa oda'),
    cannot_pay: text('The client could not pay', 'Mteja hakuweza kulipa'),
    wrong_address: text('The address was wrong', 'Anwani haikuwa sahihi'),
    code_problem: text('The client could not give their code', 'Mteja hakuweza kutoa msimbo wake'),
    driver_problem: text('The driver could not finish the delivery', 'Dereva hakuweza kumaliza'),
    goods_lost: text('The goods were not delivered or returned', 'Mzigo haukufikishwa wala kurudishwa'),
  }[reason];
}
export function vehicleLabel(vehicle: Delivery['vehicle_type'], text: Text): string {
  return vehicle === 'motorcycle' ? text('Motorcycle', 'Pikipiki') : text('Tuktuk', 'Bajaji');
}
export function eventLabel(event: string, text: Text): string {
  const labels: Record<string, string> = {
    requested: text('Shop asked for a driver', 'Duka liliomba dereva'),
    accepted: text('Driver accepted', 'Dereva alikubali'),
    arrived_at_shop: text('Driver reached the shop', 'Dereva alifika dukani'),
    driver_cancelled: text('Driver gave the delivery up', 'Dereva aliacha oda'),
    pickup_code_renewed: text('Shop made a new pickup code', 'Duka lilitengeneza msimbo mpya wa kuchukua'),
    pickup_code_refused: text('Wrong pickup code entered', 'Msimbo wa kuchukua haukuwa sahihi'),
    picked_up: text('Driver collected the goods', 'Dereva alichukua mzigo'),
    arrived_at_client: text('Driver reached the client', 'Dereva alifika kwa mteja'),
    client_code_resent: text('Client code sent again', 'Msimbo wa mteja ulitumwa tena'),
    client_code_refused: text('Wrong client code entered', 'Msimbo wa mteja haukuwa sahihi'),
    delivered: text('Delivered with the client’s code', 'Imefikishwa kwa msimbo wa mteja'),
    returning: text('Driver started the return', 'Dereva alianza kurudisha'),
    return_code_renewed: text('Shop made a new return code', 'Duka lilitengeneza msimbo mpya wa kurudisha'),
    return_code_refused: text('Wrong return code entered', 'Msimbo wa kurudisha haukuwa sahihi'),
    returned: text('Goods back at the shop', 'Mzigo umerudi dukani'),
    cancelled: text('Shop cancelled the request', 'Duka lilighairi ombi'),
    expired: text('No driver was found in time', 'Dereva hakupatikana kwa wakati'),
    staff_reassigned: text('RAVU changed the driver', 'RAVU ilibadilisha dereva'),
    staff_cancelled: text('RAVU cancelled the request', 'RAVU ilighairi ombi'),
    staff_return: text('RAVU sent the goods back', 'RAVU iliamuru mzigo urudishwe'),
    goods_lost: text('RAVU recorded the goods as lost', 'RAVU ilirekodi kuwa mzigo umepotea'),
    cash_received: text('Shop confirmed the money', 'Duka lilithibitisha fedha'),
    cash_disputed: text('Shop said the money did not arrive', 'Duka lilisema fedha hazikufika'),
    return_fee_paid: text('Shop said it paid the driver', 'Duka lilisema limemlipa dereva'),
    staff_cash_settled: text('RAVU recorded the money as paid', 'RAVU ilirekodi kuwa fedha zimelipwa'),
    staff_cash_unpaid: text('RAVU recorded the money as not paid', 'RAVU ilirekodi kuwa fedha hazijalipwa'),
  };
  return labels[event] ?? text('Update recorded', 'Taarifa imerekodiwa');
}
export function actionCopy(action: DeliveryAction, text: Text): { label: string; effect: string; danger: boolean } {
  return {
    reassignment: { label: text('Find another driver', 'Tafuta dereva mwingine'), danger: false,
      effect: text('The current driver loses this delivery and it is offered to other drivers now. The shop keeps the goods and is told.', 'Dereva wa sasa ataondolewa na oda itatolewa kwa madereva wengine sasa. Duka litabaki na mzigo na litajulishwa.') },
    cancellation: { label: text('Cancel driver request', 'Ghairi ombi la dereva'), danger: true,
      effect: text('No RAVU driver will carry this order. The order itself stays open: the shop can ask again or deliver it.', 'Hakuna dereva wa RAVU atakayebeba oda hii. Oda yenyewe inabaki wazi: duka linaweza kuomba tena au kuipeleka.') },
    return: { label: text('Send goods back to shop', 'Rudisha mzigo dukani'), danger: true,
      effect: text('The driver must take the goods back and enter the shop’s return code. The client’s code stops working and the shop owes no return fee.', 'Dereva lazima arudishe mzigo na kuweka msimbo wa kurudisha wa duka. Msimbo wa mteja hautafanya kazi na duka halitadaiwa ada ya kurudisha.') },
    loss: { label: text('Record goods as lost', 'Rekodi mzigo umepotea'), danger: true,
      effect: text('Closes the delivery as failed. The driver will owe the shop the full value of the goods. This cannot be undone.', 'Hufunga oda kuwa imeshindikana. Dereva atadaiwa na duka thamani yote ya mzigo. Haiwezi kutenduliwa.') },
  }[action];
}
export function cashStatus(debt: DeliveryCash, text: Text): { label: string; tone: Tone } {
  if (debt.status === 'settled') return { label: text('Settled', 'Limelipwa'), tone: 'success' };
  if (debt.status === 'disputed') return { label: text('Disputed', 'Linapingwa'), tone: 'danger' };
  if (debt.overdue) return { label: text('Overdue', 'Limechelewa'), tone: 'danger' };
  return debt.status === 'reported' ? { label: text('Waiting for confirmation', 'Linasubiri uthibitisho'), tone: 'pending' } : { label: text('To be paid', 'Linasubiri malipo'), tone: 'pending' };
}
export function cashDirection(debt: DeliveryCash, text: Text): string {
  return debt.kind === 'goods' ? text('Driver owes shop', 'Dereva anadaiwa na duka') : text('Shop owes driver', 'Duka linadaiwa na dereva');
}
