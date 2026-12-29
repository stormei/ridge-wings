import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {GroundPart,attachGround,groundGeometry,groundStyle} from '../src/scenery/airfield/ground.js';
import {createRunway} from '../src/flight/site-runway.js';
import {refreshGroundVertices} from '../src/scenery/bjorli/bjorli-ground-changes.js';
import {createRockField} from '../src/scenery/bjorli/rock-field.js';

test('flight runway, apron, banks, rock and airfield submission imports are independent of Three.js',()=>{
 const files=new Set(['flight/site-runway','scenery/bjorli/bjorli-airfield-surfaces',
  'scenery/bjorli/bjorli-apron-edge','scenery/bjorli/rock-field','rendering/babylon/airfield',
  'rendering/babylon/arrival-preparation'].map(name=>new URL('../src/'+name+'.js',import.meta.url).href));
 for(const file of files){
  const text=readFileSync(new URL(file),'utf8');
  for(const [,id] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]([^'"]+)['"]/g)){
   assert.doesNotMatch(id,/^(?:three(?:\/|$)|@takram\/three-)/,file);
   if(id.startsWith('.')&&/\.[cm]?[jt]s$/.test(id))files.add(new URL(id,file).href);
  }
 }
});

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const renderer={scene,materials,capabilities:{getMaxAnisotropy:()=>8},frustum:{intersectsSphere:()=>true}};
 const owner={matrixWorld:{elements:Matrix.Translation(51000,580,56000).m},updateWorldMatrix(){}};
 const layer=createAirfieldLayer(renderer);
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const draw=(mask=1)=>{layer.begin();layer.submit(owner,{layers:{mask}});};
 return {renderer,layer,owner,draw,scene};
}

test('regional strip applies its owner once, obeys masks and removes all GPU draws',t=>{
 const {renderer,layer,owner,draw,scene}=fixture(t);
 const strip=createRunway(owner,renderer,{widthM:18,runwayM:800,headingDeg:90},'test',false);
 const pavement=strip.runwayGroup.children[0];
 const warm=layer.prepare(pavement);
 assert.equal(warm.isVisible,false);
 draw();
 assert.equal(layer.entries.size,2);
 assert.equal(layer.entries.get(pavement).mesh,warm);
 const point=Vector3.TransformCoordinates(new Vector3(0,-400,.05),warm.getWorldMatrix());
 assert.ok(Vector3.Distance(point,new Vector3(51400,580.05,56000))<.002);
 draw(0);
 assert.ok(scene.meshes.every(m=>!m.isVisible));
 strip.runwayGroup.visible=false;
 draw();
 assert.ok(scene.meshes.every(m=>!m.isVisible));
 strip.dispose();
 assert.equal(layer.entries.size,0);
 assert.equal(scene.meshes.length,0);
 const grass=createRunway(owner,renderer,{widthM:18,runwayM:800,headingDeg:90,surface:'grass'},'test',false);
 draw();
 assert.equal(scene.meshes.length,0);
 grass.dispose();
});

test('shared geometry updates in place and remains valid until its last draw retires',t=>{
 const {owner,layer,draw}=fixture(t);
 const g=groundGeometry([0,0,0,0,0,1,1,0,0]);
 const a=attachGround(owner,new GroundPart(g,groundStyle()));
 const b=attachGround(owner,new GroundPart(g,groundStyle()));
 draw();
 const first=layer.entries.get(a).mesh,second=layer.entries.get(b).mesh;
 assert.equal(first.geometry,second.geometry);
 const topology=first.geometry.getIndexBuffer();
 refreshGroundVertices(g,()=>5,0,true);
 draw();
 assert.equal(second.getVerticesData('position')[1],5);
 assert.equal(second.geometry.getIndexBuffer(),topology);
 a.dispose();
 draw();
 assert.ok(second.isVisible);
 b.dispose();
});

test('rocks use Babylon thin instances and retain one allocation across prefix updates',t=>{
 const {owner,layer,draw}=fixture(t);
 const field=createRockField({scene:owner,textures:{rocks:{}}});
 const part=owner.airfieldParts[0];
 part.instances.array.set(Matrix.Identity().m);
 part.count=1;
 part.visible=true;
 draw();
 const mesh=layer.entries.get(part).mesh;
 assert.equal(mesh.thinInstanceCount,1);
 const stream=mesh.getVertexBuffer('world0').getBuffer();
 part.instances.array.set(Matrix.Identity().m,16);
 part.count=2;
 part.instances.version++;
 draw();
 assert.equal(mesh.thinInstanceCount,2);
 assert.equal(mesh.getVertexBuffer('world0').getBuffer(),stream);
 field.dispose();
 assert.ok(mesh.isDisposed());
});
