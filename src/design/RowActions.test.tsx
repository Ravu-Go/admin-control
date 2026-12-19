import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RowActions } from './RowActions';

describe('RowActions', () => {
  it('shows primary actions as named icon buttons and the rest in a "more" menu, destructive last', async () => {
    const user = userEvent.setup();
    const disable = vi.fn();
    const remove = vi.fn();
    render(<MemoryRouter><RowActions moreLabel="More actions" subject="Example Café"
      primary={[{ label: 'View profile', icon: 'eye', to: '/partners/7' }, { label: 'Edit details', icon: 'edit', to: '/partners/7/edit', hidden: true }]}
      more={[{ label: 'Delete…', icon: 'trash', danger: true, onClick: remove }, { label: 'Disable…', icon: 'pause', onClick: disable }]}/></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'View profile Example Café' })).toHaveAttribute('href', '/partners/7');
    expect(screen.queryByRole('link', { name: /Edit details/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions Example Café' }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map(item => item.textContent)).toEqual(['Disable…', 'Delete…']);
    await user.click(items[0]!);
    expect(disable).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('leaves out the "more" button when nothing is secondary', () => {
    render(<MemoryRouter><RowActions moreLabel="More actions" primary={[{ label: 'Open trip', icon: 'eye', to: '/trips/1' }]}/></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Open trip' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
  });
});
