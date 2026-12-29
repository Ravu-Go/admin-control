import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../settings/AdminSections.css';

/** Switch between passenger trips, partner orders carried by drivers, and the cash those orders leave to settle. */
export function TripSections({ current }: { current: 'trips' | 'deliveries' | 'cash' }) {
  const { i18n } = useTranslation();
  const sw = i18n.language.startsWith('sw');
  const sections = [
    { key: 'trips', href: '/trips', label: sw ? 'Safari za abiria' : 'Passenger trips' },
    { key: 'deliveries', href: '/trips/deliveries', label: sw ? 'Oda za washirika' : 'Partner deliveries' },
    { key: 'cash', href: '/trips/cash', label: sw ? 'Fedha za madereva' : 'Driver cash' },
  ];
  return <nav className="admin-sections trip-sections" aria-label={sw ? 'Sehemu za safari na ugawaji' : 'Trips and dispatch sections'}>
    {sections.map(section => <Link key={section.key} to={section.href} aria-current={section.key === current ? 'page' : undefined}>{section.label}</Link>)}
  </nav>;
}
