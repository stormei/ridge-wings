// Deterministic Cache Storage exercise in isolated Chromium contexts.
// Two sweeps over colliding 16 x 16 XYZ windows, then revisit the first.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','working'];
let sources,requests;
const server=createServer((req,res)=>{
 const path=req.url;
 if(path==='/')return res.end('<!DOCTYPE html>');
 if(sources.has(path)){
  res.setHeader('Content-Type','text/javascript');
  return res.end(sources.get(path));
 }
 if(path.startsWith('/tile/')){
  requests++;
  res.setHeader('Content-Type','image/png');
  return res.end(images[Number(path.split('/').at(-1).split('.')[0])>>4&1]);
 }
 res.writeHead(404).end();
});
let browser,images;
server.listen(0,'127.0.0.1');
await once(server,'listening');
try{
 browser=await chromium.launch({channel:'chrome'});
 console.log(browser.version());
 for(const revision of revisions){
  sources=new Map();
  for(const file of ['terrain-tile-decode.js','terrain-tile-cache.js']){
   const path='src/scenery/terrain/'+file;
   if(file==='terrain-tile-cache.js'&&revision!=='working')continue;
   sources.set('/'+file,revision==='working'?readFileSync(path):execFileSync('git',['show',revision+':'+path]));
  }
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port);
  images??=(await page.evaluate(()=>[0,1].map(n=>{
   const c=document.createElement('canvas');
   c.width=c.height=16;
   const ctx=c.getContext('2d');
   ctx.fillStyle=n?'white':'black';
   ctx.fillRect(0,0,16,16);
   return c.toDataURL().split(',')[1];
  }))).map(encoded=>Buffer.from(encoded,'base64'));
  requests=0;
  const samples=await page.evaluate(async()=>{
   // Observe completion of real asynchronous Cache Storage writes.
   const writes=new Set(),put=Cache.prototype.put;
   Cache.prototype.put=function(...args){
    const save=put.apply(this,args);
    writes.add(save);
    save.then(()=>writes.delete(save),()=>writes.delete(save));
    return save;
   };
   const {decodeTile}=await import('/terrain-tile-decode.js');
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const samples=[];
   for(const window of [0,1,0]){
    for(let layer=0;layer<12;layer++)for(let y=0;y<16;y++){
     await Promise.all(Array.from({length:16},async(_,x)=>{
      const tile=layer<8?[11+layer,y,x+16*window].join('/'):[layer+2,y,x+16*window].join('/')+'.png';
      const image=await decodeTile('/tile/'+tile,new AbortController().signal);
      ctx.drawImage(image,0,0);
      image.close();
      if(ctx.getImageData(0,0,1,1).data[0]!==255*window)throw Error('stale '+tile);
     }));
     // Keep this cold-reopen check below the intentional 32-write load shed.
     await Promise.all(writes);
    }
    // Cache puts are asynchronous. Read all keys after the writes queue.
    await Promise.all(writes);
    const counts={};
    for(const name of await caches.keys())counts[name]=(await (await caches.open(name)).keys()).length;
    samples.push({counts,usage:(await navigator.storage.estimate()).usage});
   }
   return samples;
  });
  // Reload to discard the in-memory index. The last window must survive.
  const before=requests;
  await page.reload();
  await page.evaluate(async()=>{
   const {decodeTile}=await import('/terrain-tile-decode.js');
   for(const address of ['/tile/11/0/0','/tile/13/15/15.png']){
    const image=await decodeTile(address,new AbortController().signal);
    image.close();
   }
  });
  assert.equal(requests,before,'cold reopen should hit both retained addresses');
  console.log(JSON.stringify({revision,requests,samples}));
  const bounded=revision==='working';
  assert.deepEqual(samples.map(s=>Object.values(s.counts).reduce((sum,n)=>sum+n,0)),bounded?[3072,4096,4096]:[3072,6144,6144]);
  if(bounded)assert.ok(requests>=8192&&requests<=9216);
  else assert.equal(requests,6144);
  await page.close();
 }
}finally{await browser?.close();server.close();}
