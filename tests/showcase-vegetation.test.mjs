import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {createShowcaseMesh,sampleShowcaseSurface} from '../src/showcase/showcase-mesh.js';
import {summitRefinements} from '../src/scenery/trollveggen/trollveggen-peaks.js';
import {SHOWCASE_SITE,showcaseWaterMask} from '../src/showcase/showcase-terrain.js';
import {showcaseBjorliExclusion,showcaseTreeline} from '../src/showcase/showcase-vegetation.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {applyShowcaseTreeShade} from '../src/showcase/showcase-cloud-shadows.js';
import {createAndalsnesExclusion} from '../src/scenery/vegetation/andalsnes-exclusion.js';
import {ACTION_AIRFIELD} from '../src/showcase/showcase-action.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';

test('vegetation samples agree with ray hits on both diagonals, coarse edges and refined terrain',()=>{
 const tips=[{u:.11,v:.08,height:409},{u:.91,v:.96,height:470}];
 const geometry=createShowcaseMesh({
  segments:4,edges:{north:2,south:4,west:4,east:2},
  point:(u,v)=>[u*100,400+v*10+u*v*35+5*Math.sin(u*26),v*100],
  refine:(n,positions)=>summitRefinements(tips,n,positions)
 });
 const tile={segments:4,positions:geometry.attributes.position,splits:geometry.userData.summitSplits};
 assert.equal(tile.splits.size,tips.length);
 const ray=new Ray(new Vector3(),new Vector3(0,-1,0));
 const {array}=geometry.attributes.position,indices=geometry.index.array;
 const vertex=i=>Vector3.FromArray(array,3*i);
 for(let i=0;i<120;i++){
  const u=(i+.5)/120,v=((i*73)%120+.5)/120;
  ray.origin.set(100*u,1000,100*v);
  let distance=Infinity;
  for(let k=0;k<indices.length;k+=3){
   const hit=ray.intersectsTriangle(vertex(indices[k]),vertex(indices[k+1]),vertex(indices[k+2]));
   if(hit)distance=Math.min(distance,hit.distance);
  }
  assert.ok(Math.abs(sampleShowcaseSurface(tile,u,v)-(1000-distance))<.0001);
 }
 for(const {u,v,height} of tips)assert.ok(Math.abs(sampleShowcaseSurface(tile,u,v)-height)<.0001);
 geometry.dispose();
});

function point(site,lon,lat){
 return [(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-lat)*111320];
}
test('cinematic ENLB excludes the action strip, measured runway, clubhouse and a mapped lake',()=>{
 const field=ACTION_AIRFIELD;
 const local=(x,z)=>point(SHOWCASE_SITE,field.lon+x/(111320*Math.cos(field.lat*Math.PI/180)),field.lat-z/111320);
 for(const a of [field.heading,BJORLI_RUNWAY.headingDeg*Math.PI/180]){
  for(let i=-425;i<=425;i+=5)assert.ok(showcaseBjorliExclusion(...local(Math.sin(a)*i,-Math.cos(a)*i),10));
 }
 assert.ok(showcaseBjorliExclusion(...local(264.4,241),10));
 assert.ok(showcaseBjorliExclusion(...local(9800,1900),10));
 assert.equal(showcaseBjorliExclusion(...local(-850,850),10),false);
});
test('cinematic treeline matches coastal and inland limits across a continuous route',()=>{
 const [molde]=point(SHOWCASE_SITE,7.267617,62.745594);
 const [bjorli]=point(SHOWCASE_SITE,ACTION_AIRFIELD.lon,ACTION_AIRFIELD.lat);
 assert.equal(showcaseTreeline(molde),735);
 assert.equal(showcaseTreeline(bjorli),1080);
 for(let x=molde;x<bjorli;x+=100){
  const delta=showcaseTreeline(x+100)-showcaseTreeline(x);
  assert.ok(delta>=0&&delta<2);
 }
});
test('fjord mask follows the actual source orientation in both loading paths',()=>{
 const bounds={x:-50000,y:-40000,z:6000,w:2000};
 for(const flipY of [true,false]){
  const data=Uint8Array.from(flipY?[255,0,0,0,0,15]:[0,0,15,255,0,0]);
  const mask=showcaseWaterMask({flipY,image:{width:3,height:2,data}},bounds);
  assert.equal(mask(-49000,-39500),true);
  assert.equal(mask(-49000,-38500),false);
  assert.equal(mask(-45000,-38500),true);
  assert.equal(mask(-51000,-39500),false);
 }
});
test('Åndalsnes and Rauma exclusions align with both Molde and film origins',async()=>{
 const fetchTile=async path=>new Response(await readFile(new URL('../public'+path,import.meta.url)));
 for(const origin of [SHOWCASE_SITE,{lat:62.745594,lon:7.267617}]){
  const exclude=await createAndalsnesExclusion(origin,{fetchTile});
  // Controls in the existing OSM building, bridge and river extracts.
  for(const [lon,lat] of [[7.74551,62.53185],[7.7368484,62.5326284],[7.7021693,62.5303185],[7.8876058,62.4313358]]){
   assert.ok(exclude(...point(origin,lon,lat)),[lon,lat].join(','));
  }
  assert.equal(exclude(...point(origin,8.245278,62.235)),false);
 }
});
test('cinematic trees share the animated world-space cloud field without another shadow pass',()=>{
 const time={value:17},strength={value:.32};
 const {uniforms,materials}=forestMaterials({applyCloudShade:shader=>applyShowcaseTreeShade(shader,time,strength)});
 assert.equal(uniforms.showcaseShadeTime,time);
 assert.equal(uniforms.showcaseShadeStrength,strength);
 for(const material of materials){
  assert.equal(material.fragmentShader.includes('showcaseShade(vTerrainWorldPosition)'),!material.transparent);
  assert.ok(!material.fragmentShader.includes('sampler2D showcaseShade'));
  material.dispose();
 }
});
