import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseFocus,focusFits,focusTarget,createTerrainFocus} from '../src/scenery/terrain/terrain-focus.js';
import {createCanopyField,rasterCrownTile} from '../src/scenery/vegetation/canopy-field.js';

const airport={lat:62.235,lon:8.245278};
function levels(){
 return [18,17,16,15,14,13,12].map((zoom,i)=>{
  const r=[285,570,1425,2280,6840,13680,22800][i];
  return {zoom,key:'grid'+zoom,bounds:{minX:-r,minZ:-r,maxX:r,maxZ:r},mesh:{visible:true,material:{userData:{}}}};
 });
}
test('cockpit zoom asks for higher source resolution without replacing near rings',()=>{
 const rings=levels(),target={x:4200,z:0,d:4200};
 const options={airport,rings,target};
 const wide=chooseFocus({...options,horizontalScale:1.23});
 const narrow=chooseFocus({...options,horizontalScale:5.67});
 assert.equal(wide.parent.zoom,14);
 assert.equal(wide.zoom,15);assert.equal(narrow.zoom,16);
 assert.ok(focusFits(narrow.bounds,narrow.parent,narrow.inner));
 assert.equal(chooseFocus({...options,horizontalScale:4,target:{x:0,z:0,d:300}}),null);
 assert.equal(focusFits({...narrow.bounds,minX:100},narrow.parent,narrow.inner),false);
 assert.equal(focusFits({...narrow.bounds,maxX:6800},narrow.parent,narrow.inner),false);
});
test('narrow z15 band takes four tiles and rejects off-axis targets',()=>{
 const option=x=>chooseFocus({airport,rings:levels(),target:{x,z:0,d:x},horizontalScale:5});
 const patch=option(1700);
 assert.equal(patch.zoom,17);assert.equal(patch.count,2);
 assert.ok(patch.bounds.minX<=1700&&patch.bounds.maxX>=1700);
 assert.equal(option(2240),null);
});

test('focus ray skips sky, vertical views and near field, finds rising terrain',()=>{
 const eye={x:0,y:900,z:0},sample=x=>x*.2;
 const hit=focusTarget(eye,{x:1,y:0,z:0},4,sample);
 assert.ok(hit.x>=4200&&hit.x<4480);assert.equal(hit.z,0);
 for(const y of [1,-1])assert.equal(focusTarget(eye,{x:.1,y,z:0},4,sample),null);
 assert.equal(focusTarget(eye,{x:1,y:-.8,z:0},4,sample),null);
});
test('a stale patch or failed tile cannot open a hole in a parent',async()=>{
 const rings=levels(),parent=rings[4];
 const camera={position:{x:0,y:900,z:0},projectionMatrix:{elements:[4]},getWorldDirection:()=>({x:1,y:0,z:0})};
 let time=performance.now()+1000;
 for(const mode of ['stale','fallback','complete']){
  let disposed=0,resolve;
  const load=async lod=>{
   await new Promise(done=>{resolve=done;});
   lod.key=[lod.zoom,lod.ix,lod.iy].join('/');
   lod.bounds=chooseFocus({airport,rings,target:{x:4200,d:4200,z:0},horizontalScale:4}).bounds;
   lod.mesh={removeFromParent(){disposed++;},geometry:{dispose(){}},material:{userData:{},map:{dispose(){}},dispose(){}}};
   lod.fallbackTiles=mode==='fallback'?1:0;
  };
  const focus=createTerrainFocus({airport,rings,camera,load,sample:x=>x*.2,status(){}});
  focus.update(time);assert.ok(!focus.stats.pending);
  assert.ok(focus.stats.settling);assert.ok(focus.stats.wanted);
  focus.update(time+600);assert.ok(focus.stats.pending);
  assert.equal(parent.mesh.material.userData.focusClip,undefined);
  if(mode==='stale')parent.key+='-new';
  resolve();await new Promise(setImmediate);
  assert.equal(!!parent.mesh.material.userData.focusClip,mode==='complete');
  assert.equal(focus.stats.loaded,mode==='complete'?1:0);
  if(mode==='complete'){
   assert.equal(focus.stats.key,focus.stats.wanted);
   assert.equal(focus.stats.settling,false);
   assert.equal(focus.stats.tiles,16);
   camera.getWorldDirection=()=>({x:0,y:1,z:0});
   focus.update(time+1000);
   assert.equal(focus.stats.wanted,null);
   assert.ok(focus.stats.settling);
   focus.update(time+1600);
   assert.equal(focus.stats.key,null);assert.equal(focus.stats.settling,false);
  }
  parent.key+='-moved';focus.validate();
  assert.equal(parent.mesh.material.userData.focusClip,undefined);
  focus.dispose();assert.equal(disposed,1);
  time+=6000;
 }
});

const stem=(x,z,h,kind=0)=>[x,0,z,h,6,.4,kind,1,0,0,.5,.1];
test('sunward shelter uses tallest crown, excludes ground plants and wraps negative world coordinates',()=>{
 const tile=rasterCrownTile([...stem(-2,-2,20),...stem(-2,-2,4),...stem(-126,-126,26,7)],64);
 assert.equal(tile.at(-1),159);
 assert.equal(tile[32*64+32],0);
 assert.deepEqual(tile,rasterCrownTile(stem(254,254,20),64));
});
test('canopy updates preserve RGB, publish only changed tiles and clear evictions',()=>{
 const data=new Uint8Array(128*128*4).fill(255),map={image:{width:128,data}};
 const c=createCanopyField(map),eye={x:1,z:1};
 const tile={data:stem(2,2,16)};
 const get=(x,z)=>x===0&&z===0?tile:null;
 const step=(now,read)=>{for(let n=0;n<10;n++)c.update(now,eye,true,read,1);};
 step(0,get);assert.equal(c.cells,1);
 const offset=4*(64*128+64);
 assert.deepEqual([...data.slice(offset,offset+4)],[255,255,255,128]);
 assert.equal(data[3],0);
 step(1000,get);assert.equal(c.updates,1);
 step(2000,()=>null);assert.equal(c.updates,2);assert.equal(data[offset+3],0);
 c.clear();assert.equal(c.power,0);
});

test('wide views distribute at most sixteen tiles and retire their clips and ridge slots together',async()=>{
 const {PerspectiveCamera}=await import('three');
 const {focusPlan}=await import('../src/scenery/terrain/terrain-focus.js');
 const camera=new PerspectiveCamera(65,1.45,1,30000);
 camera.position.y=900;
 camera.lookAt(4200,900,0);
 const rings=levels(),sample=x=>.2*x;
 const options={rings,camera,airport,sample};
 const plan=focusPlan(options);
 assert.ok(plan.length>=2&&plan.length<=4);
 for(const [i,{bounds:a,count}] of plan.entries()){
  assert.equal(count,2);
  for(const {bounds:b} of plan.slice(i+1)){
   assert.ok(a.maxX<=b.minX||a.minX>=b.maxX||a.maxZ<=b.minZ||a.minZ>=b.maxZ);
  }
 }
 for(const fail of [true,false]){
  const slots=new Map();
  let loads=0,released=0;
  const focus=createTerrainFocus({...options,status(){},publish:(lod,i)=>lod?slots.set(i,lod):slots.delete(i),
   load:async lod=>{
    assert.equal(slots.size,0);
    assert.equal(lod.receiver.focusClip,undefined);
    const patch=plan[loads++];
    lod.key=patch.key;lod.bounds=patch.bounds;
    lod.mesh={removeFromParent(){released++;},geometry:{dispose(){}},material:{userData:{},map:{dispose(){}},dispose(){}}};
    lod.fallbackTiles=fail&&loads===plan.length?1:0;
   }});
  const t=performance.now()+100;
  focus.update(t+300);focus.update(t+900);
  await new Promise(setImmediate);
  assert.equal(slots.size,fail?0:plan.length);
  assert.equal(focus.stats.tiles??0,slots.size*4);
  for(const [i,lod] of slots){
   assert.ok(lod.mesh.visible);
   assert.ok(lod.receiver[i?'focusClip'+i:'focusClip']);
  }
  rings[4].key+='!';
  focus.validate();
  assert.equal(slots.size,0);
  assert.equal(released,loads);
  focus.dispose();
 }
});

test('only measured bends on coarse central DTM10 patches spend extra vertices',async()=>{
 const {focusSegments}=await import('../src/scenery/terrain/terrain-focus.js');
 const patch={count:2,bounds:{minX:0,minZ:0,maxX:1140,maxZ:1140}};
 const gully=(x,z)=>Math.abs(z-570)*.55;
 assert.equal(focusSegments(patch,gully),112);
 assert.equal(focusSegments({...patch,peripheral:true},gully),64);
 assert.equal(focusSegments(patch,(x,z)=>x*.9+z*.5),64);
 assert.equal(focusSegments(patch,()=>null),64);
 assert.equal(focusSegments({...patch,count:4},gully),128);
});
