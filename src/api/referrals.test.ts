import { beforeEach,describe,expect,it,vi } from 'vitest';
import { loadReferrals,loadProgrammes,loadRewardLedger } from './referrals';
import { staffRequest } from './staff-auth';
vi.mock('./staff-auth',async()=>{const original=await vi.importActual<typeof import('./staff-auth')>('./staff-auth');return {...original,staffRequest:vi.fn()};});
const time='2026-12-02T12:00:00Z';
beforeEach(()=>vi.mocked(staffRequest).mockReset());
describe('referral boundary',()=>{
 it('rejects summaries with invented totals or write capabilities',async()=>{vi.mocked(staffRequest).mockResolvedValue({data:[],meta:{server_time:time,writes_available:true,pagination:{page:1,last_page:1,per_page:25,total:0},summary:{invitations:0,awaiting_qualification:0,confirmed_rewards:0,review_required:0},filters:{view:'all',audience:'all'},counts_scope:'permitted_referrals_for_audience'}});await expect(loadReferrals('all','all',1)).rejects.toThrow();});
 it('rejects advertised unapproved programme values',async()=>{vi.mocked(staffRequest).mockResolvedValue({data:[{id:'1',version:1,revision:1,recorded_status:'draft',terms_status:'not_approved',reward_amount_minor:500000,eligibility:null,max_rewards_per_referrer:null,expiry:null,currency:'TZS',publication_available:false}],meta:{server_time:time,writes_available:false,pagination:{page:1,last_page:1,per_page:25,total:1}}});await expect(loadProgrammes(1)).rejects.toThrow();});
 it('accepts signed append-only reversals and forwards abort signals without writes',async()=>{const signal=new AbortController().signal;vi.mocked(staffRequest).mockResolvedValue({data:[{id:'2',referral_id:'1',kind:'reversal',amount_minor:-500000,currency:'TZS',reverses_id:'1',created_at:time}],meta:{server_time:time,writes_available:false,pagination:{page:1,last_page:1,per_page:25,total:1},append_only:true,cash_balance:false}});expect((await loadRewardLedger('driver',1,'1',signal)).data[0]?.amount_minor).toBe(-500000);expect(staffRequest).toHaveBeenCalledWith('/api/v1/admin/console/reward-ledger?audience=driver&page=1&referral_id=1',undefined,signal);});
});
