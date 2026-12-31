import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ActionToast } from './ActionToast';

afterEach(() => { vi.useRealTimers(); });

it('announces success and disappears after exactly five seconds', () => {
  vi.useFakeTimers();
  render(<ActionToast message="Saved"/>);
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
  act(() => vi.advanceTimersByTime(4999));
  expect(screen.getByRole('status')).toBeVisible();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('announces errors, supports manual dismissal and restarts for a different message', () => {
  vi.useFakeTimers();
  const { rerender } = render(<ActionToast kind="error" message="Action failed"/>);
  expect(screen.getByRole('alert')).toHaveTextContent('Action failed');
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  rerender(<ActionToast kind="error" message="Try again"/>);
  expect(screen.getByRole('alert')).toHaveTextContent('Try again');
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
