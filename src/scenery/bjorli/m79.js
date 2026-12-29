import {fieldSearch} from './m77.js';
import * as THREE from 'three';
import {m78For} from './m78.js';

export function m79For(search){
 return m78For(search)&&new URLSearchParams(search).get('field79')==='1';
}
export const m79=m79For(fieldSearch(globalThis.location?.search));

export function applyAsphaltNormal(mat,loader){
 const normal=loader.load('/textures/m79/asphalt-normal.jpg');
 normal.wrapS=normal.wrapT=THREE.RepeatWrapping;
 normal.repeat.copy(mat.map.repeat);
 normal.anisotropy=mat.map.anisotropy;
 mat.normalMap=normal;
 mat.normalScale.set(.74,.74);
 mat.roughness=.86;
 mat.addEventListener('dispose',()=>normal.dispose());
}
