import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightView} from '../rendering/babylon/camera.js';

// Use the same absolute eye and off-axis projection as the renderer.
// Separate transforms preserve precision at remote scenery locations.
export class FlightProjection extends FlightView {
 project(point,result){
  Vector3.TransformCoordinatesFromFloatsToRef(point.x,point.y,point.z,this.view,result);
  return Vector3.TransformCoordinatesToRef(result,this.projection,result);
 }
}
