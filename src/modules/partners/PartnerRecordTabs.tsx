import { Link } from 'react-router-dom';
import { useCopy } from './partner-copy';
import './PartnerRecordTabs.css';

export function PartnerRecordTabs({ partnerId, active, query }: { partnerId: string; active: 'profile' | 'offers' | 'redemptions' | 'history'; query?: URLSearchParams }) {
  const { text } = useCopy();
  const base = `/partners/${encodeURIComponent(partnerId)}`;
  const target = (view: string) => { const params = new URLSearchParams(query); params.set('view', view); return `${base}/offers?${params}`; };
  return <nav className="partner-record-tabs" aria-label={text('Partner record sections', 'Sehemu za rekodi ya mshirika')}>
    <Link to={base} aria-current={active === 'profile' ? 'page' : undefined}>{text('Business profile', 'Wasifu wa biashara')}</Link>
    <Link to={target('offers')} aria-current={active === 'offers' ? 'page' : undefined}>{text('Offers', 'Ofa')}</Link>
    <Link to={target('redemptions')} aria-current={active === 'redemptions' ? 'page' : undefined}>{text('Redemptions', 'Matumizi ya ofa')}</Link>
    <Link to={target('history')} aria-current={active === 'history' ? 'page' : undefined}>{text('History', 'Historia')}</Link>
  </nav>;
}
