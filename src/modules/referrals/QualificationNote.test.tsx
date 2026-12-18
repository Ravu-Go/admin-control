import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import '../../app/i18n';
import { QualificationNote } from './QualificationNote';
import { referralSchema } from '../../api/referrals';

it('says the referral is waiting when no qualifying activity is recorded', () => {
  render(<QualificationNote qualification={null}/>);
  expect(screen.getByText(/Waiting for the invitee.s first qualifying activity/)).toBeTruthy();
});

it('shows the qualifying trip and when it happened', () => {
  render(<QualificationNote qualification={{ rule: 'first_completed_ride', evidence_id: 'ride:41', occurred_at: '2026-12-18T09:00:00Z', qualified_at: '2026-12-18T09:00:00Z', review_reasons: [] }}/>);
  expect(screen.getByText('Qualified')).toBeTruthy();
  expect(screen.getByText(/First completed trip/)).toBeTruthy();
  expect(screen.getByText('ride:41')).toBeTruthy();
  expect(screen.queryByText(/A reviewer can confirm/)).toBeNull();
});

it('explains why a referral was held for review', () => {
  render(<QualificationNote qualification={{ rule: 'first_membership_payment', evidence_id: 'payment:7', occurred_at: '2026-12-18T09:00:00Z', qualified_at: null, review_reasons: ['referrer_was_trip_counterpart'] }}/>);
  expect(screen.getByText('Held for review')).toBeTruthy();
  expect(screen.getByText('The referrer was the other person on this trip.')).toBeTruthy();
  expect(screen.getByText(/A different reviewer must approve it/)).toBeTruthy();
});

it('rejects qualification evidence that does not name a trip or payment', () => {
  const base = { id: '1', version: 1, reference: 'REF-1', referrer: { id: '2', display_name: 'A' }, invitee: { id: '3', display_name: 'B' }, surface: 'client', attribution_status: 'recorded', qualification_status: 'qualified', reward_status: 'not_requested', review_required: false, programme_version_id: '4', created_at: '2026-12-18T09:00:00Z', updated_at: '2026-12-18T09:00:00Z' };
  expect(referralSchema.safeParse({ ...base, qualification: null }).success).toBe(true);
  expect(referralSchema.safeParse({ ...base, qualification: { rule: 'first_completed_ride', evidence_id: 'account:3', occurred_at: '2026-12-18T09:00:00Z', qualified_at: null, review_reasons: [] } }).success).toBe(false);
});
