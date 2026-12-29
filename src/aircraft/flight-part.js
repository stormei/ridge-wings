import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';

// Renderer records coordinate CPU material/vertex streams, detached panel
// submissions and cockpit picking. Babylon owns every local and world pose.
export class FlightPart {
 children=[];
 parent=null;
 visible=true;
 layers={mask:1};
 userData={};
 matrixAutoUpdate=true;
 matrixWorldAutoUpdate=true;
 frustumCulled=true;
 castShadow=false;
 receiveShadow=false;
 renderOrder=0;
 local=Matrix.Identity();
 constructor(scene,name,geometry=null,material=null){
  this.node=new TransformNode(name,scene);
  this.name=name;
  this.id=this.node.uniqueId;
  this.geometry=geometry;this.material=material;
  this.position=this.node.position;
  this.scale=this.node.scaling;
  this.node.rotationQuaternion=Quaternion.Identity();
  this.quaternion=this.node.rotationQuaternion;
  this.matrix={elements:this.local.m};
  this.matrixWorld={elements:this.node.getWorldMatrix().m};
  this.isMesh=!!geometry;
  this.isGroup=!geometry;
 }
 attach(child){
  if(child.parent===this)return;
  if(child.parent)child.parent.remove(child);
  child.parent=this;child.node.parent=this.node;
  this.children.push(child);
 }
 remove(...parts){
  for(const child of parts){
   if(child.parent!==this)continue;
   child.parent=null;child.node.parent=null;
   this.children.splice(this.children.indexOf(child),1);
  }
 }
 clear(){this.remove(...this.children);}
 traverse(fn){fn(this);for(const part of this.children)part.traverse(fn);}
 traverseVisible(fn){if(this.visible){fn(this);for(const part of this.children)part.traverseVisible(fn);}}
 getObjectByName(name){
  if(this.name===name)return this;
  for(const part of this.children){const hit=part.getObjectByName(name);if(hit)return hit;}
 }
 updateMatrix(){Matrix.ComposeToRef(this.scale,this.quaternion,this.position,this.local);}
 updateWorldMatrix(parents,children){
  if(parents)this.parent?.updateWorldMatrix(true,false);
  if(this.matrixAutoUpdate)this.updateMatrix();
  this.node.computeWorldMatrix(true);
  if(this.bindMatrixInverse)this.node.getWorldMatrix().invertToRef(this.unbind);
  if(children)for(const part of this.children)part.updateWorldMatrix(false,true);
 }
 bindSkin(skeleton,bind=Matrix.Identity()){
  this.skeleton=skeleton;
  this.bindMatrix={elements:bind.m};
  this.unbind=Matrix.Identity();
  this.bindMatrixInverse={elements:this.unbind.m};
  this.isSkinnedMesh=true;
  this.frustumCulled=false;
 }
 updateMatrixWorld(){this.updateWorldMatrix(false,true);}
 dispose(){this.parent?.remove(this);this.node.dispose();this.children.length=0;}
}
export function createFlightRoot(scene,name='Aircraft'){return new FlightPart(scene,name);}
