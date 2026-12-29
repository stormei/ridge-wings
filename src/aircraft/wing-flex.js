import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {bindWingFlexMaterial} from './wing-flex-material.js';

import {WingFlexState} from './wing-bending.js';
export {WingFlexState,bendAt} from './wing-bending.js';

export function createWingFlex(model,{span=7.49442,branch=/^(wings(?:\.?15|\.?18)?$|WING_[LR]_CONTINUOUS$|AILERON_|AIRBRAKE_)/i,shaderDeformation=false}={}){
 const parts=[],state=new WingFlexState(),toModel=Matrix.Identity(),toLocal=Matrix.Identity(),local=Matrix.Identity();
 model.traverse(mesh=>{
  // Seam lines are separate EdgesGeometry children, not part of the textured
  // wing mesh. All drawable attachments in a flexing branch must receive the
  // same model-space deformation, including rotated aileron/brake overlays.
  if(!(mesh.isMesh||mesh.isLine)||!mesh.geometry?.attributes.position)return;
  // glTF primitive extras let a single node carry both flexing wing
  // seals and rigid elevator seals. Older aircraft use named branches.
  let flexing=mesh.geometry.userData.flexWithWing;
  if(flexing===undefined&&branch){
   for(let owner=mesh;owner&&owner!==model;owner=owner.parent){
    if(branch.test(owner.name)){flexing=true;break;}
   }
  }
  if(!flexing)return;
  const original=mesh.geometry,geometry=original.clone();mesh.geometry=geometry;
  const shader=shaderDeformation&&!mesh.isSkinnedMesh?bindWingFlexMaterial(mesh,span):null;
  geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1;
  parts.push({mesh,original,geometry,shader,positions:shader?null:original.attributes.position.array.slice(),normals:shader?null:original.attributes.normal?.array.slice()});
 });
 // The renderer still updates the entire aircraft before drawing. Flex
 // only needs the paths to its own meshes, including moving control pivots.
 const updated=new Set();
 function updatePath(node){
  if(!node||updated.has(node))return;
  updatePath(node.parent);
  node.updateWorldMatrix(false,false,true);
  updated.add(node);
 }
 return {state,
  reset(){state.reset();},
  update(dt,input){state.update(dt,input);
   model.updateWorldMatrix(true,false);
   updated.clear();
   updated.add(model);
   for(const part of parts){
    const {mesh,geometry,positions,normals,shader}=part;
    updatePath(mesh);
    // Compose local poses up to the aircraft. This keeps world offsets
    // out of float32 matrices even far from the departure field.
    Matrix.IdentityToRef(toModel);
    for(let node=mesh;node&&node!==model;node=node.parent){
     Matrix.FromArrayToRef(node.matrix.elements,0,local);
     toModel.multiplyToRef(local,toModel);
    }
    toModel.invertToRef(toLocal);
    if(shader){shader.update(toModel,toLocal,state.left,state.right);continue;}
    const pos=geometry.attributes.position,norm=geometry.attributes.normal;
    const m=toModel.m,inv=toLocal.m; // Normal transforms use the inverse transpose.
    const out=pos.array,normalOut=norm?.array,range=span-.32;
    // Model-relative wing transforms usually stay fixed while the aircraft
    // moves through the world. Recompute only when a control hinge moves.
    if(!part.cache||part.cache.matrix.m.some((v,i)=>Math.abs(v-m[i])>1e-10)){
     const cache={matrix:toModel.clone(),height:new Float64Array(pos.count),normal:new Float64Array(pos.count),left:new Uint8Array(pos.count)};
     for(let i=0;i<pos.count;i++){
      const j=i*3,x=m[0]*positions[j]+m[4]*positions[j+1]+m[8]*positions[j+2]+m[12],t=Math.min(1,Math.max(0,(Math.abs(x)-.32)/range));
      cache.left[i]=x<0?1:0;cache.height[i]=t*t*(3-t)/2;
      if(normals)cache.normal[i]=Math.sign(x)*(3*t-1.5*t*t)/range*(inv[4]*normals[j]+inv[5]*normals[j+1]+inv[6]*normals[j+2]);
     }
     part.cache=cache;
    }
    const cache=part.cache;
    for(let i=0;i<pos.count;i++){
     const j=i*3,px=positions[j],py=positions[j+1],pz=positions[j+2];
     const tip=cache.left[i]?state.left:state.right,height=tip*cache.height[i];
     // A model-space Y displacement becomes this single local-space vector.
     // The original local position needs no round trip through both matrices.
     out[j]=px+inv[4]*height;out[j+1]=py+inv[5]*height;out[j+2]=pz+inv[6]*height;
     if(normalOut&&normals){
      const nx=normals[j],ny=normals[j+1],nz=normals[j+2];
      const delta=tip*cache.normal[i];
      // The two inverse normal transforms cancel for the original normal.
      // Intermediate normalization cancels too; normalize only the result.
      const ax=nx-m[0]*delta,ay=ny-m[4]*delta,az=nz-m[8]*delta,scale=1/(Math.sqrt(ax*ax+ay*ay+az*az)||1);
      normalOut[j]=ax*scale;normalOut[j+1]=ay*scale;normalOut[j+2]=az*scale;
     }
    }
    pos.needsUpdate=true;if(norm)norm.needsUpdate=true;
   }
  },
  dispose(){for(const {mesh,original,geometry,shader} of parts){shader?.dispose();mesh.geometry=original;geometry.dispose();}}
 };
}
