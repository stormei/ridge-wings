// Run from the repository root. Replay each GPU copy on a CPU model with
// distinct texel IDs. A whole-atlas reference is the independent oracle.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function check(create,size,flipY){
 const totals={cases:0,copies:0,submits:0,strips:0,bytes:0,reused:0,full:0};
 const data=()=>new Uint32Array(size*size);
 const atlas={format:'rgba8unorm',usage:3,w:size,h:size,d:1,data:data()};
 const internal={_hardwareTexture:{underlyingResource:atlas},generateMipMaps:true};
 const entry={texture:{getInternalTexture:()=>internal}};
 const reference=data();
 const canvas={dataset:{}};
 let staged,finished=0;
 function offset({texture:t,origin:[x,y,z=0]},[w,h,d=1]){
  assert.ok([x,y,z,w,h,d].every(Number.isInteger));
  assert.ok(x>=0&&y>=0&&z>=0&&w>0&&h>0&&d===1);
  assert.ok(x+w<=t.w&&y+h<=t.h&&z+d<=t.d);
  return (z*t.h+y)*t.w+x;
 }
 const device={
  createTexture({format,size:[w,h,d=1]}){
   assert.equal(format,atlas.format);
   assert.ok(w*h*d*4<=6*1024*1024);
   assert.ok(!staged);
   return staged={format,w,h,d,data:new Uint32Array(w*h*d),destroy(){staged=null;}};
  },
  createCommandEncoder(){
   const ops=[];
   return {copyTextureToTexture:(...args)=>ops.push(args),finish:()=>ops};
  },
  queue:{
   submit([ops]){
    totals.submits++;
    for(const [a,b,extent] of ops){
     totals.copies++;
     const s=offset(a,extent),t=offset(b,extent);
     const [w,h]=extent;
     assert.notEqual(a.texture,b.texture);
     for(let y=0;y<h;y++){
      const start=s+y*a.texture.w;
      b.texture.data.set(a.texture.data.subarray(start,start+w),t+y*b.texture.w);
     }
    }
   },
   copyExternalImageToTexture(a,b,extent){
    totals.strips++;
    const [left,top]=a.origin,[w,h]=extent;
    assert.equal(a.flipY,flipY);
    assert.equal(b.texture,atlas);
    const t=offset(b,extent);
    for(let y=0;y<h;y++){
     const from=(flipY?size-top-h+y:top+y)*size+left;
     atlas.data.set(reference.subarray(from,from+w),t+y*size);
    }
   }
  }
 };
 const api=create({_device:device,getRenderingCanvas:()=>canvas,
  generateMipmaps(){finished++},updateDynamicTexture(){totals.full++;atlas.data.set(reference);finished++;}});
 const fade=.026,edge=Math.round(size*fade);
 let x=0,y=0,version=0;
 function source(){
  for(let j=0;j<size;j++){
   const start=(flipY?size-1-j:j)*size;
   // Different world and border coordinates must yield different words.
   const row=(j+256*y+4096)*65536;
   const fy=j<edge||j>=size-edge?j+1:0;
   for(let i=0;i<size;i++){
    const fx=i<edge||i>=size-edge?i+1:0;
    reference[start+i]=(row+i+256*x+4096)^(fy*27644437)^(fx*36839273);
   }
  }
  return {version:++version,image:{width:size,height:size},flipY,userData:{terrainAtlas:{x,y,fade}}};
 }
 api.record(entry,source());
 atlas.data.set(reference);
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1],[2,3],[-2,-3],[0,4],[0,-4]]){
  x+=dx;y+=dy;
  api.update(entry,source());
  totals.cases++;
  assert.equal(finished,totals.cases);
  assert.ok(Buffer.from(atlas.data.buffer).equals(Buffer.from(reference.buffer)),JSON.stringify({size,flipY,dx,dy}));
 }
 const snap=JSON.parse(canvas.dataset.terrainAtlas);
 assert.equal(snap.fallbacks,0);
 assert.equal(snap.partial,totals.cases);
 assert.equal(totals.full,0);
 assert.equal(totals.submits,totals.cases);
 totals.bytes=snap.uploadedBytes-size*size*4;
 totals.reused=snap.reusedBytes;
 assert.equal(totals.bytes+totals.reused,totals.cases*size*size*4);
 api.dispose();
 assert.equal(staged,null);
 return totals;
}

mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m6-upload-');
const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','working'];
const results=[];
try{
 for(const rev of revisions){
  if(rev==='working'){
   const path='src/rendering/babylon/terrain-latency.js';
   mkdirSync(dir+'/'+rev+'/src/rendering/babylon',{recursive:true});
   writeFileSync(dir+'/'+rev+'/'+path,readFileSync(path));
  }
  for(const path of ['src/rendering/babylon/terrain-atlas.js','src/scenery/terrain/terrain-imagery-feather.js']){
   const file=dir+'/'+rev+'/'+path;
   mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});
   writeFileSync(file,rev==='working'?readFileSync(path):execFileSync('git',['show',rev+':'+path]));
  }
  const {createTerrainAtlas}=await import(pathToFileURL(dir+'/'+rev+'/src/rendering/babylon/terrain-atlas.js'));
  const result={rev};
  for(const size of [2048,2560,3072])for(const flip of [true,false]){
   const report=check(createTerrainAtlas,size,flip);
   for(const [key,value] of Object.entries(report))result[key]=(result[key]??0)+value;
  }
  results.push(result);
 }
}finally{rmSync(dir,{recursive:true,force:true});}
console.table(results);
const {rev,copies,...after}=results.at(-1);
for(const {rev,copies:previous,...before} of results.slice(0,-1)){
 assert.deepEqual(before,after,rev);
 assert.ok(copies<previous,rev+' command count did not improve');
}
