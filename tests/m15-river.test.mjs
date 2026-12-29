import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {groundGeometry,floats} from '../src/scenery/airfield/ground.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {channelDirections,createBjorliRiver} from '../src/scenery/bjorli/bjorli-river.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';
import {createRiverMaterial,riverGeometry} from '../src/scenery/water/river-water.js';
import {createFlightShader} from '../src/rendering/babylon/flight-shaders.js';

function reaches(rivers,id){
 return prepareHydroTile({rivers,lakes:[]},id);
}
function directions(tiles,points){
 const g=groundGeometry(points.flatMap(([x,z])=>[x,0,z]),{deferSurface:true});
 g.index=null;
 channelDirections(g,tiles);
 const data=Array.from(g.attributes.flowDirection.array);
 g.dispose();
 return data;
}

test('flow respects downstream order and projects across tile boundaries with a finite support',()=>{
 const tiles=new Map([['0_0',reaches([{id:'A',points:[[1,10],[100,10]],width:6}],'0_0')]]);
 const [dx,dz,x,y,u,v]=directions(tiles,[[-1,10],[12,45],[23,60]]);
 assert.deepEqual([dx,dz],[1,0]);
 assert(x>0&&x<1);
 assert.deepEqual([y,u,v],[0,0,0]);
});

test('live local mesh picks up ELVIS when tiles arrive and restores still patches on eviction',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const riverTiles=new Map(),root=new GroundPart();
 const river=createBjorliRiver({root,camera:new PilotCamera(),riverTiles,
  sunDirection:new Vector3(0,1,0),isReady:()=>true,terrainRings:[],sampleHeight:()=>0});
 t.after(()=>{river.dispose();engine.dispose();});
 river.update(null,1);
 const mesh=root.children[0],attributes=mesh.geometry.attributes;
 assert(!attributes.flowDirection.array.some(Boolean));
 const id='-1_-1';
 const {rivers}=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+id+'.json.gz')));
 riverTiles.set(id,reaches(rivers,id));
 river.update(null,2);
 const flow=attributes.flowDirection;
 const [dx,dz]=directions(riverTiles,[[-155,-258]]);
 assert(dx<-.7&&dz<0,'River inspection should run northwest');
 assert(flow.array.every(Number.isFinite));
 assert(flow.array.some(Boolean));
 river.update(null,3);
 assert.equal(attributes.flowDirection,flow);
 const local=mesh.material.userData.createBabylonMaterial(scene);
 local.update();
 assert(local.material.options.attributes.includes('flowDirection'));
 assert.equal(local.material.serialize().floats.seconds,3);
 local.material.dispose();
 riverTiles.clear();
 river.update(null,4);
 assert(!attributes.flowDirection.array.some(Boolean));
});

test('only ELVIS-tagged regional strips use the shared M15 shader',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),source=createRiverMaterial();
 const geometry=riverGeometry({points:[[0,0],[100,0]],width:5},x=>-x*.05);
 t.after(()=>{source.dispose();geometry.dispose();engine.dispose();});
 for(const elvis of [false,true]){
  source.userData.elvis=elvis;
  const {material,update}=createFlightShader(scene,source,{geometry});
  update();
  assert.equal(material.shaderPath.fragmentSource.includes('channelWater('),elvis);
  material.dispose();
 }
});
