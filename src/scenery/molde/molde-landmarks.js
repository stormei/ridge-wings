import {landmarkBatches,squareSpire,slabGeometry} from '../landmark-geometry.js';
import {GroundPart,attachGround,groundStyle} from '../airfield/ground.js';
import {Vector2,Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import data from '../../../public/scenery/molde/landmarks.json' with {type:'json'};
import {landmarkMaterial} from '../landmark-materials.js';
import {createMoldeCityLandmarks} from './molde-city-landmarks.js';
import {createMoldeUrban} from './molde-urban.js';
import {createRoofLayers,createRoofMosaic,projectLandmarkRoofs} from './molde-roof-imagery.js';
import {createMoldeQuays} from './molde-quays.js';
import {buildSeilet} from '../seilet-landmark.js';

// Original flight-altitude approximations, not textured scans or BIM replicas.
export function landmarkFrame(building,site){
 const points=building.geometry.slice(0,-1).map(p=>new Vector2((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-p.lat)*111320));
 // Mapped polygon anchors, not the bbox of attached annexes. Scene axes are
 // east +X, south +Z; positive yaw sends local +X toward north.
 const seilet=building.id===88452674;
 const start=seilet?points[5].add(points[12]).scale(.5):points[1].add(points[3]).scale(.5);
 const end=seilet?points[15].clone():points[15].add(points[39]).scale(.5);
 const axis=end.subtract(start),center=start.add(end).scale(.5);
 return {x:center.x,z:center.y,points,yaw:seilet?Math.atan2(-axis.y,axis.x):Math.atan2(axis.x,axis.y),length:axis.length(),seilet};
}
export function buildMoldeLandmark(kind){
 if(kind==='seilet')return buildSeilet();
 const root=new GroundPart();root.name='Molde Cathedral';
 const materials=[groundStyle({color:0xdedbd2,roughness:.84}),groundStyle({color:0x314651,roughness:.25,metalness:.35}),groundStyle({color:0x556665,roughness:.7,metalness:.25}),groundStyle({color:0x727776,roughness:.72}),landmarkMaterial(0x974936,'tile')];
 const {add,box,finish}=landmarkBatches(materials);
 {
  // Red tiled nave / aisle; the detached tower retains its copper-grey cap.
  box(18,15,62,0,7.5,0);box(8,8,53,13,4,1);
  const roof=slabGeometry([new Vector2(-10,0),new Vector2(0,-10),new Vector2(10,0)],64);
  add(roof,4,0,15,-32,Quaternion.RotationAxis(Vector3.Right(),Math.PI/2));
  box(9,.45,55,13,8.2,1,4);
  for(const side of [-1,1])for(let z=-24;z<=24;z+=6){box(.12,8,2.2,side*9.08,10,z,1);box(.55,13,.6,side*9.35,6.5,z+2);}
  box(7,5,.15,0,2.5,-31.1,1);
  // Freestanding 50 m tower, southwest of the nave. Approximate detailing.
  const tx=-17,tz=-24;
  box(8,9,8,tx,4.5,tz);
  for(const x of [-3.25,3.25])for(const z of [-3.25,3.25])box(1.5,28,1.5,tx+x,23,tz+z);
  for(const y of [10,20,30,36])box(8,.6,8,tx,y,tz);
  box(8,5,8,tx,38.5,tz);
  add(squareSpire(6.3,9),2,tx,45.5,tz,Math.PI/4);
  for(const side of [-1,1]){box(3.5,2.8,.08,tx,38.5,tz+side*4.05,1);box(.08,2.8,3.5,tx+side*4.05,38.5,tz,1);}
 }
 finish(root);
 return root;
}
export function createMoldeLandmarks(scene,site,sampleHeight,terrainRoofLayers,urbanPreview){
 const roofLayers=terrainRoofLayers??createRoofLayers();
 const mosaic=terrainRoofLayers?null:createRoofMosaic(site,roofLayers);
 const quays=createMoldeQuays(scene,site);
 const city=createMoldeCityLandmarks(scene,site,sampleHeight,roofLayers);
 const urban=createMoldeUrban(scene,site,sampleHeight,roofLayers,urbanPreview);
 const entries=data.buildings.map(b=>{
  const frame=landmarkFrame(b,site),model=buildMoldeLandmark(frame.seilet?'seilet':'cathedral');
  projectLandmarkRoofs(model,roofLayers);model.rotation.y=frame.yaw;
  // Match the principal mapped run without scaling building height.
  if(frame.seilet){model.scale.x=frame.length/74.7;}
  else model.scale.z=frame.length/62;
  return {frame,model};
 });
 for(const e of entries){e.model.visible=false;attachGround(scene,e.model);}
 let next=0,disposed=false;
 return {update(time,camera){if(disposed)return;mosaic?.update(camera);quays.update(time,camera);urban.update(time,camera);if(time<next)return;city.update(time);next=time+2;for(const {frame,model} of entries){const h=sampleHeight(frame.x,frame.z);if(h===null||!Number.isFinite(h))continue;model.position.set(frame.x,h-.4,frame.z);model.visible=true;}},dispose(){disposed=true;mosaic?.dispose();quays.dispose();urban.dispose();city.dispose();for(const {model} of entries)model.dispose();}};
}
