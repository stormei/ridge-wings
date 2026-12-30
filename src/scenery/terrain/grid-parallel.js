import {gridLane,stackSpace} from './grid-lane.js';
// Imported WASM memory is private to one terrain worker and its helper.
// The lower 2 MiB hold the two stacks. The remaining 34 MiB fit both
// packed surveys and a 1025² grid. No renderer or contact buffer is shared.
const pages=576;
export function supportsGridThreads(scope){
 return scope.crossOriginIsolated===true&&scope.navigator?.hardwareConcurrency>=4&&
  typeof scope.SharedArrayBuffer==='function'&&typeof scope.Worker==='function'&&
  typeof scope.Atomics?.wait==='function'&&typeof scope.document==='undefined';
}

export function gridLayout({width,height,data},fine){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||
    data.length!==4*width*height||fine&&fine.length!==16000000)return null;
 const low=stackSpace+8,high=low+width*height*2;
 const axes=Math.ceil((high+(fine?8000000:0))/8)*8;
 if(axes+16*1025+20*1025**2>pages*65536)return null;
 return {low,high:fine?high:0,axes,width,height};
}

export async function parallelSampler({dtm10,dtm1}){
 if(!dtm10||!supportsGridThreads(globalThis))return null;
 const layout=gridLayout(dtm10,dtm1);
 if(!layout)return null;
 let helper,timer;
 try{
  const response=await fetch(new URL('../../wasm/grid_parallel.wasm',import.meta.url),{signal:AbortSignal.timeout(1500)});
  if(!response.ok)return null;
  const module=await WebAssembly.compile(await response.arrayBuffer());
  const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true});
  const {rows,flag}=gridLane(module,memory,false);
  const {low,high,axes,width,height}=layout;
  helper=new Worker(new URL('./grid-lane-worker.js',import.meta.url),{type:'module'});
  await new Promise((resolve,reject)=>{
   timer=setTimeout(reject,1500);
   helper.onmessage=()=>resolve();
   helper.onerror=e=>{e.preventDefault();reject();};
   helper.postMessage({module,memory});
   function copy(raw,ptr){
    const packed=new Uint16Array(memory.buffer,ptr,raw.length/4);
    for(let i=0;i<packed.length;i++)packed[i]=raw[4*i]*256+raw[4*i+1];
   }
   copy(dtm10.data,low);
   if(high)copy(dtm1,high);
  });
  // This function runs only inside the dedicated terrain-grid worker.
  // Keep grid cache updates in order. Never wait on the flight thread.
  return (east,south)=>{
   const n=east.length;
   if(!helper||n>1025||n!==south.length)return null;
   const axis=new Float64Array(memory.buffer,axes,n*2);
   axis.set(east);axis.set(south,n);
   const values=axes+n*16,positions=values+8*n*n;
   const first=n>=129?Math.floor(n/2):n;
   const params=[low,high,width,height,axes,n];
   try{
    if(first<n){
     Atomics.store(flag,0,0);
     helper.postMessage([...params,first,n,values+8*first*n,positions+12*first*n]);
    }
    rows(...params,0,first,values,positions);
    if(first<n){
     Atomics.wait(flag,0,0,75);
     if(Atomics.load(flag,0)!==1)throw Error('Grid helper unavailable');
    }
    return {values:new Float64Array(memory.buffer,values,n*n),
     positions:new Float32Array(memory.buffer,positions,n*n*3).slice(),parallel:first<n};
   }catch{
    // Abandon the whole shared arena. The caller samples this grid in JS.
    helper.terminate();helper=null;return null;
   }
  };
 }catch{
  helper?.terminate();
  return null;
 }finally{clearTimeout(timer);}
}
