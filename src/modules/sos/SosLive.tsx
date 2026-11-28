import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authorizeSosStream, loadSos, loadSosStream, sosKeys } from '../../api/sos';
import { origin, StaffAuthError } from '../../api/staff-auth';
import { useStaffSession } from '../../app/StaffSession';

type State={openCount:number|null;unassigned:number|null;connection:'connecting'|'live'|'polling';serverTime:string|null};
const Context=createContext<State>({openCount:null,unassigned:null,connection:'polling',serverTime:null});
export function SosLiveProvider({children}:{children:ReactNode}){
  const {session,clear}=useStaffSession();const client=useQueryClient();
  const enabled=!!session?.enabled_features.includes('sos')&&session.permissions.includes('sos.read');
  const result=useQuery({queryKey:sosKeys.list('open',1),queryFn:({signal})=>loadSos('open',1,signal),enabled,refetchInterval:15_000,retry:false});
  const [connection,setConnection]=useState<State['connection']>('connecting');
  useEffect(()=>{if(result.error instanceof StaffAuthError&&[401,419].includes(result.error.status))clear();},[result.error,clear]);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();let dispose:(()=>void)|undefined;
    const reset=window.setTimeout(()=>setConnection('connecting'),0);
    void (async()=>{
      try{
        const stream=await loadSosStream(controller.signal);
        if(controller.signal.aborted)return;
        // The approved deployment exposes WSS at the API origin; never follow an arbitrary returned host.
        const api=new URL(origin());
        if(!stream.available||stream.host!==api.hostname||stream.port!==Number(api.port||443)){setConnection('polling');return;}
        const {default:Pusher}=await import('pusher-js');if(controller.signal.aborted)return;
        const socket=new Pusher(stream.key,{cluster:'mt1',wsHost:stream.host,wssPort:stream.port,forceTLS:true,enabledTransports:['ws'],disableStats:true,
          channelAuthorization:{transport:'ajax',endpoint:origin()+'/api/v1/admin/console/sos-stream/auth',customHandler:(params,callback)=>{void authorizeSosStream(params.socketId,params.channelName,controller.signal).then(value=>{if(!controller.signal.aborted)callback(null,value);}).catch(error=>{if(!controller.signal.aborted){callback(error instanceof Error?error:new Error('Stream authorization failed'),null);setConnection('polling');if(error instanceof StaffAuthError&&[401,419].includes(error.status))clear();}});}}});
        const channel=socket.subscribe(stream.channel);
        const refresh=()=>{void client.invalidateQueries({queryKey:sosKeys.all});};
        channel.bind('pusher:subscription_succeeded',()=>{setConnection('live');refresh();});
        channel.bind('sos.changed',refresh);channel.bind('pusher:subscription_error',()=>setConnection('polling'));
        socket.connection.bind('disconnected',()=>setConnection('polling'));socket.connection.bind('unavailable',()=>setConnection('polling'));socket.connection.bind('error',()=>setConnection('polling'));
        dispose=()=>{channel.unbind_all();socket.disconnect();};
      }catch(error){if(!controller.signal.aborted){setConnection('polling');if(error instanceof StaffAuthError&&[401,419].includes(error.status))clear();}}
    })();
    return()=>{window.clearTimeout(reset);controller.abort();dispose?.();};
  },[enabled,session?.staff_id,session?.permissions,client,clear]);
  const available=enabled&&!result.isError&&!!result.data;
  return <Context.Provider value={{openCount:available?result.data!.meta.open_count:null,unassigned:available?result.data!.meta.unassigned_count:null,serverTime:available?result.data!.meta.server_time:null,connection:available?connection:'polling'}}>{children}</Context.Provider>;
}
export function useSosLive(){return useContext(Context);}
