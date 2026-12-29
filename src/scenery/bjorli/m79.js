import {fieldSearch} from './m77.js';
import * as THREE from 'three';
import {m79For} from './field-features.js';
export {m79For};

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
