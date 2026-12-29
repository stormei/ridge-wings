// Isolate production workers from rendering. Time both transfers and all
// worker-side copies. Alternate order so neither path always warms up first.
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const [base='tmp/m115/m114',candidate='tmp/m115/candidate']=process.argv.slice(2);
async function workerFile(dir){
 const files=(await readdir(dir+'/assets')).filter(f=>/^terrain-morph-worker-.*\.js$/.test(f));
 assert.equal(files.length,1);
 return files[0];
}
const server=await preview({build:{outDir:candidate},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage();
 const path=resolve(base,'assets',await workerFile(base));
 await page.route('**/baseline.js',route=>route.fulfill({path,contentType:'text/javascript'}));
 await page.goto(server.resolvedUrls.local[0]+'flightline-glider.svg');
 const results=await page.evaluate(async file=>{
  const workers=[new Worker('/baseline.js'),new Worker('/assets/'+file)];
  function grid(n,size){
   const row=n+1;
   const axes=Float32Array.from({length:2*row},(_,i)=>size*(2*(i%row)/n-1));
   const baseHeights=Float32Array.from({length:row**2},(_,i)=>600+300*Math.sin(i%row*.02)+500*Math.cos(Math.floor(i/row)*.035));
   return {segments:n,axes,baseHeights,bounds:{minX:-size,maxX:size,minZ:-size,maxZ:size}};
  }
  let id=0;
  async function run(worker,fixture,wasm=true){
   const input=structuredClone(fixture);
   const transfers=input.surfaces.flatMap(s=>[s.axes.buffer,s.baseHeights.buffer]);
   if(input.coarse)transfers.push(input.coarse.positions.buffer);
   const done=new Promise((ok,fail)=>{
    worker.onmessage=({data})=>data.error?fail(Error(data.error)):ok(data);
    worker.onerror=e=>fail(Error(e.message));
   });
   const start=performance.now();
   worker.postMessage({id:++id,input,wasm},transfers);
   const data=await done;
   return {...data,ms:performance.now()-start};
  }
  function equal(a,b){
   if(a.length!==b.length)throw Error('chain length');
   for(const [i,s] of a.entries()){
    const other=b[i];
    for(const k of ['positions','normals','blocks']){
     const x=new Uint8Array(s[k].buffer),y=new Uint8Array(other[k].buffer);
     if(x.length!==y.length||x.some((v,j)=>v!==y[j]))throw Error(k+' mismatch');
    }
    for(const k of ['box','sphere'])if(JSON.stringify(s[k])!==JSON.stringify(other[k]))throw Error(k+' mismatch');
   }
  }
  const results=[];
  const far=grid(448,45000);
  const parent={segments:448,bounds:far.bounds,positions:new Float32Array(449*449*3)};
  for(let i=0;i<far.baseHeights.length;i++)parent.positions[i*3+1]=far.baseHeights[i];
  const fixtures=[{surfaces:[far]},{surfaces:[grid(320,900)],coarse:parent},
   {surfaces:[grid(160,4000)],coarse:parent},
   {surfaces:[448,384,320,144,160,320].map((n,i)=>grid(n,45000/2**i))}];
  for(const fixture of fixtures){
   const times=[[],[]],sizes=fixture.surfaces.map(s=>s.segments);
   let memory,cold;
   for(let i=-5;i<40;i++){
    const pair=[];
    for(const k of (i%2===0?[1,0]:[0,1])){
     const data=await run(workers[k],fixture);
     if(k===1){
      if(data.stats.wasmSurfaces!==sizes.length)throw Error('Unexpected fallback');
      memory=data.stats.memory;
     }
     if(i>=0)times[k].push(data.ms);
     pair[k]=data;
    }
    if(i===-5){
     cold=pair.map(d=>d.ms);
     equal(pair[0].result,pair[1].result);
     equal(pair[0].result,(await run(workers[1],fixture,false)).result);
    }
   }
   results.push({sizes,cold,memory,times});
  }
  workers.forEach(w=>w.terminate());
  return results;
 },await workerFile(candidate));
 for(const {sizes,cold,memory,times} of results){
  console.log({sizes,cold,memory,medianAndP95:times.map(t=>{
   const a=t.slice().sort((x,y)=>x-y);
   return [(a[19]+a[20])/2,a[37]];
  })});
 }
 await writeFile(candidate+'-worker.json',JSON.stringify({browser:browser.version(),results},null,2));
}finally{await browser?.close();await server.close();}
