import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { origin, staffRequest, StaffAuthError } from '../api/staff-auth';
import { useStaffSession } from './StaffSession';

const streamSchema=z.object({data:z.discriminatedUnion('available',[z.object({available:z.literal(false)}),z.object({available:z.literal(true),key:z.string(),host:z.string(),port:z.number().int().min(1).max(65535),channel:z.string().regex(/^private-console\.\d+\.\d+\.(sos|dispatch|verification)$/)})])});
/** Shared owner: session-bound metadata invalidation only, with a truthful polling fallback. */
export function useConsoleStream(resource:'sos'|'dispatch'|'verification',enabled:boolean,prefix:'sos'|'trips'|'verification-cases'){
  const {session,clear}=useStaffSession();const client=useQueryClient();
  const [connection,setConnection]=useState<'connecting'|'live'|'polling'>('connecting');
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();let dispose:(()=>void)|undefined;
    const reset=window.setTimeout(()=>setConnection('connecting'),0);
    const endpoint=`/api/v1/admin/console/${resource}-stream`;
    void (async()=>{try{
      const parsed=streamSchema.safeParse(await staffRequest(endpoint,undefined,controller.signal));
      if(controller.signal.aborted)return;
      if(!parsed.success)throw new StaffAuthError(0,'unavailable');
      const stream=parsed.data.data;const api=new URL(origin());
      if(!stream.available||!stream.channel.endsWith(`.${resource}`)||stream.host!==api.hostname||stream.port!==Number(api.port||443)){setConnection('polling');return;}
      const {default:Pusher}=await import('pusher-js');if(controller.signal.aborted)return;
      const socket=new Pusher(stream.key,{cluster:'mt1',wsHost:stream.host,wssPort:stream.port,forceTLS:true,enabledTransports:['ws'],disableStats:true,
        channelAuthorization:{transport:'ajax',endpoint:origin()+endpoint+'/auth',customHandler:(params,callback)=>{void staffRequest(endpoint+'/auth',{socket_id:params.socketId,channel_name:params.channelName},controller.signal).then(value=>{if(controller.signal.aborted)return;const signed=z.object({auth:z.string()}).safeParse(value);if(!signed.success)throw new StaffAuthError(0,'unavailable');callback(null,signed.data);}).catch(error=>{if(!controller.signal.aborted){callback(error instanceof Error?error:new Error('Stream authorization failed'),null);setConnection('polling');if(error instanceof StaffAuthError&&[401,419].includes(error.status))clear();}});}}});
      const channel=socket.subscribe(stream.channel);const refresh=()=>{void client.invalidateQueries({queryKey:[prefix]});};
      channel.bind('pusher:subscription_succeeded',()=>{setConnection('live');refresh();});channel.bind(`${resource}.changed`,refresh);channel.bind('pusher:subscription_error',()=>setConnection('polling'));
      for(const event of ['disconnected','unavailable','error'])socket.connection.bind(event,()=>setConnection('polling'));
      dispose=()=>{channel.unbind_all();socket.disconnect();};
    }catch(error){if(!controller.signal.aborted){setConnection('polling');if(error instanceof StaffAuthError&&[401,419].includes(error.status))clear();}}})();
    return()=>{window.clearTimeout(reset);controller.abort();dispose?.();};
  },[resource,enabled,prefix,session?.staff_id,session?.permissions,client,clear]);
  return enabled?connection:'polling';
}
