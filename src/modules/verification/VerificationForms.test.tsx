import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewFieldDialog } from './ReviewFieldDialog';
import type { Extraction } from '../../api/verification';

const field: Extraction = {id:'301',version:2,field:'expires_on',extracted_value:'2029-06-18',profile_value:null,confidence:null,provider:null,flagged:true,confirmed_by:null,created_at:'2026-11-28T09:00:00Z',updated_at:'2026-11-28T09:00:00Z',created_by:null,updated_by:null};
describe('verification field checks',()=>{
  it('requires evidence confirmation and retains an unchanged retry key after failure',async()=>{
    const user=userEvent.setup();const save=vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    render(<ReviewFieldDialog field={field} onCancel={vi.fn()} onSave={save}/>);
    await user.click(screen.getByRole('button',{name:'Confirm field'}));expect(save).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('What did you check?'),'Read expiry directly from the image');
    await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Confirm field'}));
    await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('alert')).toBeVisible();
    await user.click(screen.getByRole('button',{name:'Confirm field'}));await waitFor(()=>expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[0]?.slice(0,2)).toEqual(['2029-06-18','Read expiry directly from the image']);
    expect(save.mock.calls[0]?.[2]).toBe(save.mock.calls[1]?.[2]);
  });
  it('blocks Escape and close while the field command is pending',async()=>{
    const user=userEvent.setup();const cancel=vi.fn();let resolve!:()=>void;
    const save=vi.fn(()=>new Promise<void>(done=>{resolve=done;}));
    render(<ReviewFieldDialog field={field} onCancel={cancel} onSave={save}/>);
    await user.type(screen.getByLabelText('What did you check?'),'Read expiry directly from the image');await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button',{name:'Confirm field'}));await waitFor(()=>expect(save).toHaveBeenCalledOnce());
    fireEvent(screen.getByRole('dialog'),new Event('cancel',{cancelable:true}));await user.click(screen.getByRole('button',{name:'Close'}));expect(cancel).not.toHaveBeenCalled();
    resolve();await waitFor(()=>expect(screen.getByRole('button',{name:'Confirm field'})).toBeEnabled());
  });
});
