import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import {swath} from '../src/flight/bjorli-flora.js';
import {bjorliVerge,densityBudget} from '../src/flight/bjorli-verge.js';

test('Bjorli grass follows the runway frame, fades with height and leaves pavement clear',()=>{
 const runway=new GroundPart();
 runway.rotation.y=Math.PI/3;
 runway.position.set(-4,0,-1);
 const grass=bjorliVerge(runway,12,850);
 runway.updateWorld(Matrix.Identity());
 const move=(x,y,z)=>grass.update(Vector3.TransformCoordinates(new Vector3(x,y,z),runway.world));
 const active=()=>runway.children.filter(t=>t.visible);
 move(0,1,0);
 assert.ok(active().length>0&&active().length<runway.children.length);
 const tile=active().find(t=>t.position.z===12.5&&t.name.includes('verge'));
 assert.equal(tile.scale.y,1);
 move(0,22,0);
 // The shader fades in world metres, so adjacent draws must retain
 // identical transforms even across the old altitude cutoff.
 assert.equal(tile.scale.y,1);
 assert.deepEqual(tile.material.userData.vergeFade,[38,196]);
 move(0,35,0);
 assert.ok(active().some(t=>t.position.z>130&&t.name.includes('verge')));
 assert.ok(active().every(t=>Math.abs(t.position.z)<216));
 move(0,135,0);
 assert.equal(active().length,0);
 move(0,1,900);
 assert.equal(active().length,0);
 const geometries=new Set(runway.children.map(t=>t.geometry));
 assert.equal(geometries.size,6);
 for(const g of geometries){
  assert.ok(g.boundingBox.min.x>0);
 }
 assert.ok(runway.children.every(t=>t.position.x>0||t.position.z<275||t.position.z>375));
 grass.dispose();
 assert.equal(runway.children.length,0);
});

test('swaths, wheel path and outer growth stay in their intended zones',()=>{
 assert.ok(swath(8,0)<swath(7,0)*.7);
 assert.ok(swath(4,0)!==swath(5,0));
 const runway=new GroundPart(),grass=bjorliVerge(runway,12,850);
 const flora=runway.children.find(t=>t.name.includes('flora')).geometry;
 const {position,color}=flora.attributes;
 let flowers=0,shrubs=0,stones=0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i);
  if(y>.55){assert.ok(x>13);shrubs++;}
  if(color.getX(i)>.5&&y>.2){assert.ok(x>11);flowers++;}
  if(x<1&&y>.012)stones++;
 }
 assert.ok(flowers>200&&shrubs>200&&stones>200);
 grass.dispose();
});

test('wind shears both sides downwind while ground points stay anchored',()=>{
 const runway=new GroundPart(),grass=bjorliVerge(runway,12,850);
 grass.update(new Vector3(0,1,0),.016,6,0);
 for(const tile of runway.children.filter(t=>t.visible)){
  tile.updateWorld(Matrix.Identity());
  const foot=tile.world.getTranslation();
  assert.ok(Vector3.Distance(foot,tile.position)<1e-6);
  assert.ok(tile.world.m[4]>0);
 }
 grass.update(new Vector3(0,1,0),.016);
 assert.ok(runway.children.filter(t=>t.visible).every(t=>t.shearX===0));
 grass.dispose();
});

test('GPU pressure and slow frames both reduce coverage with gradual recovery',()=>{
 for(const [dt,gpu] of [[.016,28],[.033,0]]){
  const budget=densityBudget();
  for(let i=0;i<220;i++)budget(dt,gpu);
  assert.equal(budget(dt,gpu),0);
  for(let i=0;i<100;i++)budget(.016,10);
  const partial=budget(.016,10);
  assert.ok(partial>0&&partial<.5);
  for(let i=0;i<450;i++)budget(.016,10);
  assert.equal(budget(.016,10),1);
 }
});

test('fast rolls trim the extra grass and expired GPU readings allow recovery',()=>{
 const runway=new GroundPart(),grass=bjorliVerge(runway,12,850);
 const eye=new Vector3(0,1,0),stats={gpuSamples:1,gpuMs:34};
 const fill=()=>runway.children.some(t=>t.visible&&t.name.includes('undergrowth'));
 grass.update(eye,.016);
 assert.ok(fill());
 grass.update(eye,.016,0,0,undefined,20);
 assert.ok(!fill());
 assert.ok(runway.children.some(t=>t.visible&&t.name.includes('verge')));
 for(let i=0;i<140;i++)grass.update(eye,.016,0,0,stats);
 assert.equal(grass.quality,0);
 for(let i=0;i<500;i++)grass.update(eye,.016,0,0,stats);
 assert.equal(grass.quality,1);
 assert.ok(fill());
 grass.dispose();
});

test('M72 comparison keeps the three static templates and ignores wind',()=>{
 const runway=new GroundPart(),grass=bjorliVerge(runway,12,850,false);
 grass.update(new Vector3(0,1,0),.016,6,7);
 assert.equal(new Set(runway.children.map(t=>t.geometry)).size,3);
 for(const tile of runway.children.filter(t=>t.visible)){
  assert.equal(tile.geometry.attributes.position.count,38000*3);
  assert.ok(tile.shearX===0&&tile.shearZ===0);
 }
 grass.dispose();
});

test('the threshold retains close cover on both sides at the lowest parked budget',()=>{
 const runway=new GroundPart(),grass=bjorliVerge(runway,12,850);
 const eye=new Vector3(0,1,380);
 for(let i=0;i<120;i++)grass.update(eye,.033);
 assert.equal(grass.quality,0);
 const close=runway.children.filter(t=>t.name.includes('undergrowth')&&t.position.z===387.5);
 assert.equal(close.length,2);
 assert.ok(close.every(t=>t.visible&&t.scale.y>.95));
 const {geometry,material}=close[0];
 assert.equal(material.map,close[1].material.map);
 assert.ok(material.alphaTest>0&&material.map.generateMipmaps);
 const {data,width,height}=material.map.image;
 const coverage=y=>{
  let n=0;
  for(let i=0;i<width;i++)if(data[4*(y*width+i)+3])n++;
  return n/width;
 };
 assert.ok(coverage(0)>.75&&coverage(height-1)===0);
 assert.ok(geometry.index.count/3<40000);
 assert.ok(geometry.attributes.uv.count===geometry.attributes.position.count);
 let disposed=false;
 material.map.onDisposeObservable.add(()=>{disposed=true;});
 grass.dispose();
 assert.ok(disposed);
});
