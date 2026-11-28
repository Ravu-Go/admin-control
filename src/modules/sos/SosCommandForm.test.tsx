import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { commandSos, type SosDetail } from '../../api/sos';
import { SosCommandForm } from './SosCommandForm';
vi.mock('../../api/sos',async original=>({...await original<typeof import('../../api/sos')>(),commandSos:vi.fn()}));
const now='2026-11-28T12:00:00Z';
const incident:SosDetail={id:'82',version:1,trip_id:'402',person:{id:'14',display_name:'Fictional A.',kind:'driver'},status:'contacting',assigned_to:'1',received_at:now,updated_at:now,acknowledged_at:now,resolved_at:null,position_at:null,accuracy_meters:null,location_stale_after_seconds:120,location:null,outcome:null,follow_up_owner_id:null,events:[]};
describe('SOS command review',()=>{
  it('validates response evidence and sends nothing until explicit confirmation',async()=>{
    const user=userEvent.setup();vi.mocked(commandSos).mockResolvedValue(incident);const done=vi.fn();const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    render(<QueryClientProvider client={client}><SosCommandForm mode="notes" incident={incident} canConfirm onCancel={vi.fn()} onDone={done}/></QueryClientProvider>);
    await user.click(screen.getByRole('button',{name:'Review action…'}));expect(commandSos).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox'),'Fictional contact method, time and outcome retained');await user.click(screen.getByRole('button',{name:'Review action…'}));
    expect(commandSos).not.toHaveBeenCalled();await user.type(screen.getByLabelText('Reason — required'),'Record the checked fictional response evidence');await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Confirm'}));
    await waitFor(()=>expect(done).toHaveBeenCalledOnce());expect(commandSos).toHaveBeenCalledWith('82','notes',expect.objectContaining({version:1,confirmed:true,note:'Fictional contact method, time and outcome retained'}),expect.any(String));
  });
  it('retains the draft but blocks a changed incident version',async()=>{
    const user=userEvent.setup();const client=new QueryClient();const props={mode:'notes' as const,incident,canConfirm:true,onCancel:vi.fn(),onDone:vi.fn()};
    const renderForm=(version:number)=><QueryClientProvider client={client}><SosCommandForm {...props} incident={{...incident,version}}/></QueryClientProvider>;
    const {rerender}=render(renderForm(1));await user.type(screen.getByRole('textbox'),'Fictional evidence remains a draft');rerender(renderForm(2));
    expect(screen.getByRole('textbox')).toHaveValue('Fictional evidence remains a draft');expect(screen.getByRole('button',{name:'Review action…'})).toBeDisabled();
  });
});
