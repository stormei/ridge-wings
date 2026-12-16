import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoverPool,planCoverShift} from '../src/scenery/terrain/terrain-cover-shift.js';
import {createTerrainCoverReader} from '../src/scenery/terrain/terrain-cover.js';
import {retainedRegion} from '../src/rendering/babylon/terrain-atlas.js';

const near={startX:40,startY:70,count:8,fade:.035};
function area(r){return r.width*r.height;}
function separate(a,b){
 return a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y;
}

test('CPU strips agree with the GPU overlap at all Bjorli sizes and in every direction',()=>{
 for(const [count,fade] of [[8,.035],[8,.065],[10,.025],[10,.075],[12,.075]]){
  const side=count*256,step=Math.floor(count/4);
  for(const dx of [-step,0,step])for(const dy of [-step,0,step]){
   if(!dx&&!dy)continue;
   const x=near.startX+dx,y=near.startY+dy;
   const plan=planCoverShift({...near,count,fade},x,y);
   const expected=retainedRegion(side,{x:near.startX,y:near.startY,fade},{x,y,fade});
   assert.deepEqual(plan.keep,expected);
   const all=[plan.keep,...plan.patches];
   for(const a of all){
    assert.ok(a.x>=0&&a.x+a.width<=side&&a.y>=0&&a.y+a.height<=side);
    for(const b of all)if(a!==b)assert.ok(separate(a,b));
   }
   assert.equal(all.reduce((sum,r)=>sum+area(r),0),side*side);
   let fetches=0;
   for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const covered=i+dx>=0&&j+dy>=0&&i+dx<count&&j+dy<count;
    assert.equal(plan.reuse(i,j),covered);
    if(!covered)fetches++;
   }
   assert.equal(fetches,count**2-(count-Math.abs(dx))*(count-Math.abs(dy)));
  }
 }
});

test('parent repairs refetch only substituted tiles and include their changed feather boundary',()=>{
 const lod={...near,fallbackKeys:new Set(['40/70','44/72']),fallbackTiles:2};
 const repair=planCoverShift(lod,40,70);
 assert.equal(repair.repairs,2);
 for(let i=0;i<8;i++)for(let j=0;j<8;j++){
  const valid=!lod.fallbackKeys.has((40+i)+'/'+(70+j));
  assert.equal(repair.reuse(i,j),valid);
 }
 const {keep,patches}=repair;
 assert.deepEqual(patches.slice(-2),[{x:72,y:72,width:184,height:184},{x:1024,y:512,width:256,height:256}]);
 for(const p of patches)for(const q of patches)if(p!==q)assert.ok(separate(p,q));
 assert.equal(patches.reduce((n,p)=>n+area(p),0),2048**2-area(keep)+184**2+256**2);
 const moved=planCoverShift(lod,42,70);
 assert.equal(moved.repairs,1);
 assert.ok(!moved.reuse(2,2));
 assert.ok(moved.reuse(0,0));
 assert.ok(!moved.reuse(6,1));
});

test('incomplete metadata, jumps and many holes take safe full preparation paths',()=>{
 assert.equal(planCoverShift({...near,fallbackTiles:1},42,70),null);
 assert.equal(planCoverShift(near,40,70),null);
 assert.equal(planCoverShift(near,32,70),null);
 assert.equal(planCoverShift(near,40,63).patches,null);
 const keys=new Set(Array.from({length:8},(_,i)=>(40+i)+'/71'));
 const widespread=planCoverShift({...near,fallbackTiles:keys.size,fallbackKeys:keys},40,70);
 assert.equal(widespread.patches,null);
 assert.ok(widespread.reuse(2,2));
 assert.ok(!widespread.reuse(2,1));
});

function fakeCanvas(width,height=width){
 const calls=[];
 return {width,height,calls,getContext:()=>({drawImage:(...args)=>calls.push(args)})};
}
function ring(count){
 const size=count*256;
 return {...near,count,sourceCanvas:fakeCanvas(size),mesh:{material:{map:{image:fakeCanvas(size)}}}};
}

test('the source pool retains at most one canvas per size and never edits the live image',()=>{
 const stats={pooledBytes:0,canvasesReused:0};
 const pool=createCoverPool(fakeCanvas,stats);
 const a=ring(8);
 const moved=pool.shift(a,42,70);
 assert.deepEqual(moved.source.calls,[[a.sourceCanvas,512,0,1536,2048,0,0,1536,2048]]);
 assert.deepEqual(a.sourceCanvas.calls,[]);
 assert.deepEqual(moved.display.calls,[]);
 pool.release(a.sourceCanvas);
 pool.release(a.sourceCanvas);
 assert.equal(stats.pooledBytes,16*1024**2);
 const b=ring(8),next=pool.shift(b,40,68);
 assert.equal(next.source,a.sourceCanvas);
 assert.equal(stats.canvasesReused,1);
 pool.release(b.sourceCanvas);
 pool.release(next.source);
 assert.equal(next.source.width,0);
 const c=ring(12);
 pool.shift(c,43,70);
 pool.release(c.sourceCanvas);
 assert.equal(stats.pooledBytes,36*1024**2);
 assert.equal(b.sourceCanvas.width,0);
 pool.dispose();
 assert.equal(stats.pooledBytes,0);
 assert.equal(c.sourceCanvas.width,0);
});

test('display composition keeps shifted interior, stamps changed strips and closes every bitmap',t=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>fakeCanvas(0)};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const off=createTerrainCoverReader({incremental:false});
 assert.equal(off.shift(near,42,70),null);
 const reader=createTerrainCoverReader({incremental:true});
 const moved=reader.shift(ring(8),42,70);
 let closed=0;
 const feather={width:2048,height:2048,close(){closed++;}};
 const full=reader.compose({feather});
 assert.deepEqual(full.calls,[[feather,0,0]]);
 const patches=moved.patches.map(({x,y})=>({x,y,feather}));
 const after=reader.compose({patches},moved);
 assert.deepEqual(after.calls,[
  [moved.display,584,0,1392,2048,72,0,1392,2048],
  [feather,0,0],[feather,1464,0]
 ]);
 assert.equal(closed,3);
 assert.equal(reader.stats.featherPixelsSkipped,1392*2048);
 assert.equal(reader.stats.partialJobs,1);
 reader.dispose();
 off.dispose();
});
