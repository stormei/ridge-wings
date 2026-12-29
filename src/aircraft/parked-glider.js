import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart} from './flight-part.js';
import {flightBounds} from './flight-bounds.js';

// Solve the bank angle from the actual underside geometry: central wheel and
// lowered wing touch the same plane, with every sampled vertex above it.
export function parkGlider(root){
 root.updateMatrixWorld(true);
 const bounds=flightBounds(root),center=bounds.center,span=bounds.max.x-bounds.min.x;
 const points=[],p=new Vector3();
 root.traverse(mesh=>{if(!mesh.isMesh||!mesh.visible)return;for(let parent=mesh.parent;parent;parent=parent.parent)if(!parent.visible)return;if(/collision|proxy|reference|shadow|helper/i.test(mesh.name))return;const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(materials.every(m=>!m?.visible||m.opacity===0))return;const position=mesh.geometry?.attributes.position;if(!position)return;for(let i=0;i<position.count;i++){Vector3.TransformCoordinatesFromFloatsToRef(position.getX(i),position.getY(i),position.getZ(i),mesh.node.getWorldMatrix(),p);points.push([p.x-center.x,p.y,p.z-center.z]);}});
 const minima=angle=>{let middle=Infinity,wing=Infinity;const c=Math.cos(angle),s=Math.sin(angle);for(const [x,y] of points){const h=x*s+y*c;if(Math.abs(x)<span*.08)middle=Math.min(middle,h);if(x<-span*.38)wing=Math.min(wing,h);}return {middle,wing};};
 let low=0,high=Math.PI/18;
 for(let i=0;i<30;i++){const mid=(low+high)/2,v=minima(mid);if(v.wing>v.middle)low=mid;else high=mid;}
 const angle=(low+high)/2;
 const parking=new FlightPart(root.node.getScene(),'Parked glider');parking.attach(root);root.position.x-=center.x;root.position.z-=center.z;Quaternion.RotationAxisToRef(Vector3.Forward(),angle,parking.quaternion);parking.updateMatrixWorld(true);
 let minimum=Infinity;for(const [x,y] of points)minimum=Math.min(minimum,x*Math.sin(angle)+y*Math.cos(angle));parking.position.y=-minimum+.002;parking.updateMatrixWorld(true);
 return parking;
}
