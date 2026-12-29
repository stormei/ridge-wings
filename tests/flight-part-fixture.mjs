import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
export {FlightPart} from '../src/aircraft/flight-part.js';
export {flightGeometryFromVertexData as streams} from '../src/aircraft/flight-geometry.js';
export {FlightMaterial,AircraftMap} from '../src/aircraft/gltf-materials.js';
export {CreateDiscVertexData} from '@babylonjs/core/Meshes/Builders/discBuilder.js';
export {CreatePlaneVertexData} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
export {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
export function testScene(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 scene.useRightHandedSystem=true;
 t.after(()=>engine.dispose());
 return scene;
}
