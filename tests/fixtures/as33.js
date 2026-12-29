import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {flightModel,box} from './flight-model.js';
import {FlightPart} from '../../src/aircraft/flight-part.js';
import {loadFlightGLTF} from '../../src/aircraft/flight-gltf.js';
import {AircraftMap,FlightMaterial} from '../../src/aircraft/gltf-materials.js';
export {FlightMaterial};
export {box};
export const scene=flightModel(test).node.getScene();
export const group=(name='')=>new FlightPart(scene,name);
export const mesh=(geometry=box(),material=new FlightMaterial(),name='')=>new FlightPart(scene,name,geometry,material);
export const image=()=>new AircraftMap({width:1,height:1});
export async function aircraft(name='as33-me/AS33-Me-electric-v1.glb',bytes){
 const url=new URL('../../aircraft/'+name,import.meta.url);
 const asset=await loadFlightGLTF(scene,url,{bytes:bytes??readFileSync(url),imageDecoder:()=>({width:1,height:1})});
 test.after(()=>asset.dispose());
 return asset;
}
export function worldPoint(out,part,positions,i){
 Vector3.FromArrayToRef(positions.array,3*i,out);
 return Vector3.TransformCoordinatesToRef(out,part.node.getWorldMatrix(),out);
}
