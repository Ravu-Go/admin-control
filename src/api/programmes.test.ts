import { beforeEach,expect,it,vi } from 'vitest';
import { loadProgrammeDrafts,programmeCommand,type ProgrammeFields } from './programmes';
import { staffRequest } from './staff-auth';
vi.mock('./staff-auth',async()=>{const original=await vi.importActual<typeof import('./staff-auth')>('./staff-auth');return {...original,staffRequest:vi.fn()};});
beforeEach(()=>vi.mocked(staffRequest).mockReset());
const fields:ProgrammeFields={terms:{en:'',sw:''},audience:null,qualification_rule:null,reward_type:null,reward_amount_minor:null,benefit:{en:'',sw:''},max_rewards_per_referrer:null,effective_at:null,ends_at:null};
it('rejects incomplete or permissive programme responses',async()=>{vi.mocked(staffRequest).mockResolvedValue({data:[{id:'1',can_publish:true}],meta:{server_time:new Date().toISOString(),reward_issuance_available:true}});await expect(loadProgrammeDrafts(1)).rejects.toThrow();});
it('never sends local secrets or client approval flags in a draft command',async()=>{vi.mocked(staffRequest).mockResolvedValue({data:{}});const command={version:1,confirmed:true as const,reason:'Fictional explicit reason',idempotencyKey:'fictional-command-key',password:'must-not-send'};await expect(programmeCommand('create',null,{...fields,can_publish:true} as ProgrammeFields,command)).rejects.toThrow();expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/referral-programme-drafts',{...fields,reason:command.reason,confirmed:true},undefined,false,'fictional-command-key','POST');});
