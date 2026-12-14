import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

describe('Select', () => {
  it('is a labelled native select that forwards its ref and change events', async () => {
    const ref = createRef<HTMLSelectElement>();
    const onChange = vi.fn();
    render(<label>Business type<Select ref={ref} value="" onChange={event => onChange(event.target.value)}>
      <option value="" disabled>Choose a business type</option><option value="5">Health &amp; welfare</option>
    </Select></label>);
    const select = screen.getByRole('combobox', { name: 'Business type' });
    expect(select).toBe(ref.current);
    expect(select.tagName).toBe('SELECT');
    expect(select).toHaveClass('select');
    expect(select).not.toHaveClass('is-compact');
    await userEvent.selectOptions(select, '5');
    expect(onChange).toHaveBeenCalledWith('5');
  });
  it('marks the compact density and keeps the chevron out of the accessibility tree', () => {
    const { container } = render(<Select aria-label="Area" density="compact" fieldClassName="wide"><option value="">All areas</option></Select>);
    expect(screen.getByRole('combobox', { name: 'Area' })).toHaveClass('select', 'is-compact');
    expect(container.querySelector('.select-field')).toHaveClass('wide');
    expect(container.querySelector('.select-chevron')).toHaveAttribute('aria-hidden', 'true');
  });
});
