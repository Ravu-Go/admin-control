import {beforeEach,describe,expect,it,vi} from 'vitest';
import {StaffAuthError,staffRequest} from './staff-auth';
import {loadProviderDraft,readProviderCredential,uploadProviderCredential,providerProposalAction} from './provider-governance';
import {draftFixture} from '../../tests/support/provider-governance-api';
vi.mock('./staff-auth',async()=>{const actual=await vi.importActual<typeof import('./staff-auth')>('./staff-auth');return {...actual,staffRequest:vi.fn()};});
const command={version:3,reason:'Fictional credential inspection',confirmed:true as const,idempotencyKey:'test-command'};
describe('provider governance client',()=>{
 beforeEach(()=>vi.mocked(staffRequest).mockReset());
 it('accepts only masked strict response shapes',async()=>{const data=draftFixture();vi.mocked(staffRequest).mockResolvedValue({data:{...data,phone:'+255712345678'},meta:{server_time:new Date().toISOString(),request_id:null,money_moved:false}});await expect(loadProviderDraft('91')).rejects.toBeInstanceOf(StaffAuthError);});
 it('uses media validation and a fresh disclosure UUID and key on every attempt',async()=>{const row=draftFixture();vi.mocked(staffRequest).mockResolvedValue(new Blob(['fictional'],{type:'image/png'}));const first=await readProviderCredential(row,row.credentials[0]!,command);const second=await readProviderCredential(row,row.credentials[0]!,command);expect(first.viewId).not.toBe(second.viewId);const calls=vi.mocked(staffRequest).mock.calls;expect(calls[0]![6]).toBe('blob');expect(calls[0]![4]).not.toBe(calls[1]![4]);});
 it('refuses HTML private previews',async()=>{const row=draftFixture();vi.mocked(staffRequest).mockResolvedValue(new Blob(['<script>'],{type:'text/html'}));await expect(readProviderCredential(row,row.credentials[0]!,command)).rejects.toBeInstanceOf(StaffAuthError);});
 it('serializes versioned multipart uploads and publication without actor or owner flags',async()=>{const row=draftFixture();vi.mocked(staffRequest).mockResolvedValue({data:row,meta:{server_time:new Date().toISOString(),request_id:null,money_moved:false}});await uploadProviderCredential(row,new File(['fictional'],'credential.png',{type:'image/png'}),'service_credential','',command);const form=vi.mocked(staffRequest).mock.calls[0]![1] as FormData;expect(form.get('version')).toBe('3');expect(form.get('request_hash')).toBe(row.request_hash);await providerProposalAction(row,'publish',{...command,reason:''});expect(vi.mocked(staffRequest).mock.calls[1]![1]).toEqual({confirmed:true,version:3,request_hash:row.request_hash,languages_checked:['en','sw']});});
});
