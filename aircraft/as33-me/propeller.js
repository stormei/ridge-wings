import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createPropellerVisual} from '../../src/aircraft/powered/propeller-visual.js';

export function bindElectricPropeller(shaft){
 const blades=shaft.children.filter(child=>child.isMesh && /fixed_blade/.test(child.name));
 if(blades.length!==2)throw new Error('Expected two AS 33 Me propeller blades');
 const exposure=createPropellerVisual(blades,shaft,new Vector3(0,0,1),{
  diameterM:1.2,fadeStart:450,fadeEnd:1000,discEnd:1000,bladeColor:blades[0].material.color.clone(),angularWidth:new Vector2(.45,.07)
 });
 // Both blades lie along shaft-local Y in the indexed pose.
 if(shaft.node)exposure.mesh.quaternion.set(0,0,Math.SQRT1_2,Math.SQRT1_2);
 else exposure.mesh.rotateZ(Math.PI/2);
 return exposure;
}
