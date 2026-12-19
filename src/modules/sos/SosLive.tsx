import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadSos, sosKeys } from '../../api/sos';
import { StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';
import { useConsoleStream } from '../../app/useConsoleStream';

type State={openCount:number|null;unassigned:number|null;connection:'connecting'|'live'|'polling';serverTime:string|null};
const Context=createContext<State>({openCount:null,unassigned:null,connection:'polling',serverTime:null});
export function SosLiveProvider({children}:{children:ReactNode}){
  const {session,clear}=useStaffSession();
  const enabled=!!session?.enabled_features.includes('sos')&&session.permissions.includes('sos.read');
  const result=useQuery({queryKey:sosKeys.list('open',1),queryFn:({signal})=>loadSos('open',1,signal),enabled,refetchInterval:15_000,retry:false});
  const connection=useConsoleStream('sos',enabled,'sos');
  useEffect(()=>{if(result.error instanceof StaffAuthError&&[401,419].includes(result.error.status))clear();},[result.error,clear]);
  const available=enabled&&!result.isError&&!!result.data;
  return <Context.Provider value={{openCount:available?result.data!.meta.open_count:null,unassigned:available?result.data!.meta.unassigned_count:null,serverTime:available?result.data!.meta.server_time:null,connection:available?connection:'polling'}}>{children}</Context.Provider>;
}
export function useSosLive(){return useContext(Context);}
