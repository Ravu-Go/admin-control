import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { loadShop, type Partner, type PartnerShopLink } from '../../api/partners';
import { Panel, StatusBadge } from '../../design/components';
import { DocumentChecklist, useUploads } from './DocumentStatus';
import { eatDate, statusLabel, statusTone, useCopy, type Text } from './partner-copy';

const shopStatus = (status: string, text: Text) => status === 'pending' ? text('Awaiting review', 'Inasubiri ukaguzi') : statusLabel(status, text);
const ownerStatus = (status: string, text: Text) => ({ active: text('Active', 'Hai'), suspended: text('Suspended', 'Imesimamishwa'), closed: text('Closed', 'Imefungwa'),
  deleted: text('Deleted', 'Imefutwa') } as Record<string, string>)[status] ?? status;

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt>{label}</dt><dd>{children}</dd></div>;

/** Everything the console knows about the business and the merchant behind it, in one place. */
export function BusinessDetailsPanel({ partner }: { partner: Partner }) {
  const { text } = useCopy();
  const owner = partner.owner;
  return <Panel title={text('Business details', 'Taarifa za biashara')} description={text('Contact details are masked. Passwords are never shown: they are stored hashed.', 'Mawasiliano yamefichwa. Nenosiri halionyeshwi kamwe: huhifadhiwa kwa njia fiche.')}>
    <dl className="partner-summary">
      <Fact label={text('Business name', 'Jina la biashara')}>{partner.name}</Fact>
      <Fact label={text('Business type', 'Aina ya biashara')}>{partner.category}</Fact>
      <Fact label={text('Business phone', 'Simu ya biashara')}>{partner.contact_masked}</Fact>
      <Fact label={text('Registered address', 'Anwani iliyosajiliwa')}>{partner.address}</Fact>
      <Fact label={text('Merchant', 'Mfanyabiashara')}>{owner ? <>{owner.name}{owner.status !== 'active' && <> <StatusBadge status={owner.status === 'deleted' ? 'danger' : 'neutral'} label={ownerStatus(owner.status, text)}/></>}</> : text('No merchant account linked', 'Hakuna akaunti ya mfanyabiashara')}</Fact>
      {owner && <><Fact label={text('Merchant email', 'Barua pepe ya mfanyabiashara')}>{owner.email_masked ?? '—'}</Fact>
        <Fact label={text('Merchant phone', 'Simu ya mfanyabiashara')}>{owner.phone_masked ?? '—'}</Fact></>}
      <Fact label={text('Consent evidence', 'Ushahidi wa ridhaa')}>{partner.consent_evidence_id ?? <StatusBadge status="danger" label={text('Missing', 'Haupo')}/>}</Fact>
      <Fact label={text('Branches', 'Matawi')}>{partner.locations.length}</Fact>
      <Fact label={text('Added', 'Imeongezwa')}>{eatDate(partner.created_at)}</Fact>
      <Fact label={text('Last changed', 'Ilibadilishwa mwisho')}>{eatDate(partner.updated_at)} · {text('version', 'toleo')} {partner.version}</Fact>
      {partner.policy_approval.approved_at && <Fact label={text('Approved on', 'Iliidhinishwa')}>{eatDate(partner.policy_approval.approved_at)}</Fact>}
    </dl>
  </Panel>;
}

/** The merchant's shops: the one this partner came from in full, the others as links. */
export function MerchantShopsPanel({ partner }: { partner: Partner }) {
  const { text } = useCopy();
  const shops: PartnerShopLink[] = partner.shops.length ? partner.shops : partner.shop ? [partner.shop] : [];
  const linked = shops[0];
  if (!linked) return null;
  return <Panel title={shops.length > 1 ? `${text('Merchant shops', 'Maduka ya mfanyabiashara')} · ${shops.length}` : text('Merchant shop', 'Duka la mfanyabiashara')}
    description={text('The shop this partner was registered from comes first. Open a shop to review it and its uploads.', 'Duka ambalo mshirika huyu alisajiliwa kutoka kwake linaanza. Fungua duka kulikagua pamoja na hati zake.')}>
    <LinkedShop shop={linked}/>
    {shops.length > 1 && <ul className="merchant-shop-list" aria-label={text('Other shops of this merchant', 'Maduka mengine ya mfanyabiashara huyu')}>
      {shops.slice(1).map(shop => <li key={shop.id}>
        <Link to={`/partners/shops/${encodeURIComponent(shop.id)}`}>{shop.name}</Link>
        <StatusBadge status={statusTone(shop.status)} label={shopStatus(shop.status, text)}/>
      </li>)}
    </ul>}
  </Panel>;
}

function LinkedShop({ shop }: { shop: PartnerShopLink }) {
  const { text } = useCopy();
  // Full shop details are a bonus: the summary above still renders if this read is refused or fails.
  const detail = useQuery({ queryKey: ['shop', shop.id], queryFn: ({ signal }) => loadShop(shop.id, signal), retry: false });
  const uploads = useUploads('shops', shop.id, null);
  const full = detail.data;
  return <>
    <dl className="partner-facts">
      <dt>{text('Shop', 'Duka')}</dt><dd><Link to={`/partners/shops/${encodeURIComponent(shop.id)}`}>{shop.name}</Link></dd>
      <dt>{text('Status', 'Hali')}</dt><dd><StatusBadge status={statusTone(shop.status)} label={shopStatus(shop.status, text)}/></dd>
      {full && <>
        <dt>{text('Business type', 'Aina ya biashara')}</dt><dd>{full.business_category}</dd>
        <dt>{text('Shop phone', 'Simu ya duka')}</dt><dd>{full.contact_masked}</dd>
        <dt>{text('Address', 'Anwani')}</dt><dd>{full.address} · {full.area_code}</dd>
        <dt>{text('Listing consent', 'Ridhaa ya kuorodheshwa')}</dt><dd>{full.consent_confirmed ? <StatusBadge status="success" label={text('Confirmed', 'Imethibitishwa')}/> : <StatusBadge status="danger" label={text('Not confirmed', 'Haijathibitishwa')}/>}</dd>
        <dt>{text('Registered', 'Imesajiliwa')}</dt><dd>{eatDate(full.created_at)}</dd>
        {full.reviewed_at && <><dt>{text('Last review', 'Ukaguzi wa mwisho')}</dt><dd>{eatDate(full.reviewed_at)}{full.review_reason ? ` · ${full.review_reason}` : ''}</dd></>}
      </>}
    </dl>
    <DocumentChecklist appLicence={full?.business_licence_document ?? shop.business_licence_document} uploads={uploads} label={text('Shop documents', 'Hati za duka')}/>
  </>;
}
