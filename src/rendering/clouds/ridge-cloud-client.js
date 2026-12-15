// One bounded in-flight job. A worker never owns or advances thermal parcels.
export function createRidgeCloudClient({airport,tiles,workerFactory=()=>new Worker(new URL('./ridge-cloud-worker.js',import.meta.url),{type:'module'})}){
 let worker,pending=null,result=null,serial=0,failed=false,revision=0;
 const sent=new Map();
 const status={mode:'worker',jobs:0,workerMs:0,mainMs:0};
 function fail(){failed=true;status.mode='fallback';worker?.terminate();pending=null;}
 try{worker=workerFactory();worker.onerror=fail;worker.onmessageerror=fail;
  worker.onmessage=({data})=>{
   if(!pending||data.id!==pending.id)return;
   if(data.error){fail();return;}
   result={key:pending.key,signature:pending.signature,received:performance.now(),sources:data.sources};status.workerMs=data.ms;status.jobs++;pending=null;
  };
 }catch{fail();}
 return {status,
  sources(model,p){
   if(failed)return undefined; // Existing synchronous path.
   if(pending&&performance.now()-pending.started>10000){fail();return undefined;}
   const changed=[];
   for(const [key,pixels] of tiles)if(key.startsWith('11/')&&sent.get(key)!==pixels)changed.push([key,pixels]);
   // Do not send a second job or detach elevation arrays used by the renderer.
   if(changed.length&&!pending)revision++;
   const key=`${revision}:${model.ridgeCloudKey(p)}`;
   const signature=`${revision}:${model.ridgeCloudKey(p,false)}`;
   if(!pending&&result?.key!==key){
    const start=performance.now(),id=++serial;
    try{
     const job=model.ridgeCloudJob(p);
     pending={id,key,signature,started:start};
     worker.postMessage({id,job,airport,tiles:changed});
     for(const [k,v] of changed)sent.set(k,v);
    }catch{fail();return undefined;}
    status.mainMs=performance.now()-start;
   }
   // Retain a recent identical-condition result across the 5 s cache boundary
   // to prevent flicker, but never reuse it after wind/profile/region changes.
   return result?.key===key||(result?.signature===signature&&pending&&performance.now()-pending.started<6000)?result.sources:[];
  },
  dispose(){worker?.terminate();pending=null;result=null;sent.clear();failed=true;status.mode='disposed';}
 };
}
