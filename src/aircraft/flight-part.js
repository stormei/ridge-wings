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
 localStamp=-1;
 lastPose=new Float64Array(10);
 worldRevision=0;
 parentRevision=-1;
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
  child.parentRevision=-1;
  this.children.push(child);
 }
 remove(...parts){
  for(const child of parts){
   if(child.parent!==this)continue;
   child.parent=null;child.node.parent=null;
   child.parentRevision=-1;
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
  this.syncWorld(children);
 }
 syncWorld(children){
  // Controls can change twice within one render ID. Compare unrounded local
  // values, including in-place quaternion edits and manually posed pilot joints.
  const p=this.position,q=this.quaternion,s=this.scale,a=this.lastPose;
  const changed=!this.worldRevision||p.x!==a[0]||p.y!==a[1]||p.z!==a[2]||
   q.x!==a[3]||q.y!==a[4]||q.z!==a[5]||q.w!==a[6]||s.x!==a[7]||s.y!==a[8]||s.z!==a[9];
  const parentRevision=this.parent?.worldRevision??0;
  // A local-only read (e.g. pilot posing) may have composed a transient
  // pose before the control returned to its original position.
  if(this.matrixAutoUpdate&&(changed||this.localStamp!==this.local.updateFlag)){
   this.updateMatrix();
   this.localStamp=this.local.updateFlag;
  }
  if(changed||this.parentRevision!==parentRevision){
   if(changed){
    a[0]=p.x;a[1]=p.y;a[2]=p.z;a[3]=q.x;a[4]=q.y;a[5]=q.z;a[6]=q.w;
    a[7]=s.x;a[8]=s.y;a[9]=s.z;
   }
   // The parent is already current. Forcing Babylon here would recursively
   // recompute every ancestor for each leaf.
   this.node.markAsDirty();
   const world=this.node.computeWorldMatrix();
   if(this.bindMatrixInverse)world.invertToRef(this.unbind);
   this.parentRevision=parentRevision;
   this.worldRevision++;
  }
  if(children)for(const part of this.children)part.syncWorld(true);
 }
 bindSkin(skeleton,bind=Matrix.Identity()){
  this.skeleton=skeleton;
  this.bindMatrix={elements:bind.m};
  this.unbind=Matrix.Identity();
  this.bindMatrixInverse={elements:this.unbind.m};
  this.parentRevision=-1;
  this.isSkinnedMesh=true;
  this.frustumCulled=false;
 }
 updateMatrixWorld(){this.updateWorldMatrix(this.parent instanceof FlightPart,true);}
 dispose(){this.parent?.remove(this);this.node.dispose();this.children.length=0;}
}
export function createFlightRoot(scene,name='Aircraft'){return new FlightPart(scene,name);}
