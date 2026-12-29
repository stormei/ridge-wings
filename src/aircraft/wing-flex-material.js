import {Matrix,Vector2} from '@babylonjs/core/Maths/math.vector.js';

// The Babylon colour plugin and the shadow depth wrapper read this same
// per-attachment pose. Separate depth and distance materials are unnecessary.
export function bindWingFlexMaterial(mesh,span){
 const original=mesh.material,owned=[];
 const pose={flexToModel:{value:Matrix.Identity()},flexToLocal:{value:Matrix.Identity()},
  flexTips:{value:new Vector2()},flexSpan:{value:span}};
 function adapt(source){
  const material=source.clone();
  material.userData.wingFlex=pose;
  owned.push(material);
  return material;
 }
 mesh.material=Array.isArray(original)?original.map(adapt):adapt(original);
 return {
  update(toModel,toLocal,left,right){
   pose.flexToModel.value.copyFrom(toModel);
   pose.flexToLocal.value.copyFrom(toLocal);
   pose.flexTips.value.set(left,right);
  },
  dispose(){mesh.material=original;for(const material of owned)material.dispose();}
 };
}
