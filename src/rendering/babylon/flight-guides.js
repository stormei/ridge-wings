import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {linearSwatch} from '../clouds/sky-colour.js';

// All marker dimensions are in airport metres. The guide is drawn in
// the landscape pass so terrain can occlude the distant task labels.
export function createFlightGuides({scene,materials},points,capacity=90){
 const owners=[];
 function surface(mesh,rgb,alpha,additive=false){
  const m=mesh.material=new PBRMaterial(mesh.name,scene);
  m.unlit=true;
  m.imageProcessingConfiguration=materials.processing;
  m.albedoColor=linearSwatch(rgb);
  m.alpha=alpha;
  m.transparencyMode=Material.MATERIAL_ALPHABLEND;
  m.disableDepthWrite=true;
  if(additive)m.alphaMode=Constants.ALPHA_ADD;
  mesh.isPickable=false;
  mesh.layerMask=scene.defaultRenderableLayerMask;
  return m;
 }
 function label(parent,text,y,width,height){
  const plane=CreatePlane(text,{width,height},scene);
  plane.parent=parent;plane.position.y=y;
  plane.billboardMode=Mesh.BILLBOARDMODE_ALL;
  const m=surface(plane,0xffffff,1);
  const texture=m.albedoTexture=new DynamicTexture(text,{width:768,height:144},scene,true);
  m.backFaceCulling=false;
  texture.hasAlpha=m.useAlphaFromAlbedoTexture=true;
  const c=texture.getContext();
  c.fillStyle='rgba(35,25,7,.78)';
  c.beginPath();c.roundRect(8,8,752,128,38);c.fill();
  c.strokeStyle='rgba(255,190,70,.9)';c.lineWidth=6;c.stroke();
  c.fillStyle='#ffd88c';c.font='700 39px Manrope, sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillText(text,384,73);
  texture.update();
 }
 function ring(parent,radius,tube,sides,segments,color,opacity){
  const mesh=new Mesh('Turnpoint',scene);
  mesh.parent=parent;
  const positions=[],indices=[],normals=[];
  for(let i=0;i<segments;i++){
   const angle=i*2*Math.PI/segments,x=Math.cos(angle),y=Math.sin(angle);
   for(let j=0;j<sides;j++){
    const a=j*2*Math.PI/sides,c=Math.cos(a),s=Math.sin(a),r=radius+tube*c;
    positions.push(x*r,y*r,tube*s);normals.push(x*c,y*c,s);
    const lo=i*sides,hi=(i+1)%segments*sides,k=(j+1)%sides;
    indices.push(lo+j,hi+j,lo+k,hi+j,hi+k,lo+k);
   }
  }
  mesh.setVerticesData('position',positions);
  mesh.setVerticesData('normal',normals);
  mesh.setIndices(indices);
  surface(mesh,color,opacity).backFaceCulling=false;
  return mesh;
 }
 function owner(name){
  const root=new TransformNode(name,scene);
  owners.push(root);root.setEnabled(false);
  return root;
 }
 const taskMarkers=points.map(({x,z,radius,name},i)=>{
  const root=owner(name);
  root.position.set(x,0,z);
  const gate=ring(root,radius,8,6,72,i===points.length-1?0x7ee99a:0xffb43b,.7);
  gate.rotation.x=Math.PI/2;gate.position.y=16;
  const beam=CreateCylinder('Task beam',{diameterTop:18,diameterBottom:36,height:470,tessellation:10,cap:Mesh.NO_CAP},scene);
  beam.parent=root;beam.position.y=250;
  surface(beam,0xffb43b,.12,true).backFaceCulling=false;
  label(root,name,520,460,86);
  return root;
 });
 function mission(name,home=false){
  const root=owner(name);
  root.billboardMode=Mesh.BILLBOARDMODE_ALL;
  ring(root,65,3,8,64,home?0x7ee99a:0xffce67,.85);
  label(root,name,home?95:90,home?250:240,home?47:45);
  return root;
 }
 const missionRing=mission('HOME · AIRFIELD',true);
 const challengeMarkers=[mission('NEAR · WEAK'),mission('DETOUR · STRONG')];
 const trail=new Mesh('Thermal history',scene);
 const positions=new Float32Array(capacity*3),colors=new Float32Array(capacity*3);
 trail.setVerticesData('position',positions,true,3);
 trail.setVerticesData('color',colors,true,3);
 trail.setIndices(Uint16Array.from({length:capacity},(_,i)=>i));
 surface(trail,0xffffff,.46,true).fillMode=Material.LineStripDrawMode;
 trail.useVertexColors=true;trail.hasVertexAlpha=false;
 trail.alwaysSelectAsActiveMesh=true;trail.alphaIndex=5;
 trail.isVisible=false;
 function refresh(count){
  trail.setEnabled(count>1);
  if(count<2)return;
  trail.updateVerticesData('position',positions,true);
  trail.updateVerticesData('color',colors);
  trail.subMeshes[0].indexCount=count;
 }
 refresh(0);
 return {taskMarkers,missionRing,challengeMarkers,trail,positions,colors,refresh,
  dispose(){for(const root of owners)root.dispose(false,true);trail.dispose(false,true);}
 };
}
