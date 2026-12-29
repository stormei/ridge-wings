import {readFileSync} from 'node:fs';
import {after} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {loadFlightGLTF} from '../../src/aircraft/flight-gltf.js';
import {AircraftMap} from '../../src/aircraft/gltf-materials.js';
const engine=new NullEngine({useHighPrecisionMatrix:true});
export const world=new Scene(engine);
world.useRightHandedSystem=true;
after(()=>engine.dispose());
export const texture=()=>new AircraftMap({width:1,height:1});
export function parse(bytes){
 return loadFlightGLTF(world,'arcus.glb',{bytes,imageDecoder:()=>({width:1,height:1})});
}
export function asset(scene,url){
 return parse(readFileSync(new URL('../../public'+url,import.meta.url)));
}
export async function arcusScene(name=0){
 const file=typeof name==='number'?'arcus-s-lod'+name+'.glb':name;
 return (await asset(world,'/models/arcus-s/'+file)).scene;
}
export const angle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b)/(a.length()*b.length()))));
export function watchDisposal(target,callback){
 const dispose=target.dispose.bind(target);
 target.dispose=()=>{callback();dispose();};
}
// Source callbacks are invoked at named points. These fixtures isolate the
// optical source edits from the renderer's native WGSL compilation.
export const vertexShader=['common','beginnormal_vertex','begin_vertex','morphtarget_vertex','project_vertex'].map(name=>'#include <'+name+'>').join('\n');
export const fragmentShader=['common','clipping_planes_fragment','map_fragment','color_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','clearcoat_normal_fragment_maps','emissivemap_fragment','lights_physical_fragment','lights_fragment_end','aomap_fragment','opaque_fragment'].map(name=>'#include <'+name+'>').join('\n');
