import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundGeometry,floats} from '../airfield/ground.js';

// Batch relative to the holder. A later height correction translates the
// entire model without invalidating the baked positions or lightmap UVs.
export function batchStaticProp(root){
 const groups=new Map();
 function visit(part,parent){
  if(!part.visible)return;
  part.updateWorld(parent);
  if(part.children.length){
   for(const child of part.children)visit(child,part.world);
   return;
  }
  const g=part.geometry,m=part.material;
  if(!g?.index||part.instances||m.transparent||m.transmission||m.alphaTest||m.displacementMap||
     part.world.determinant()<=0||g.dynamicFields)return;
  if(Object.keys(g.attributes).some(k=>!['position','normal','uv','uv2'].includes(k)))return;
  part.residentProp=true;
  if(!groups.has(m))groups.set(m,new Map());
  const layouts=groups.get(m);
  const key=[part.castShadow,part.receiveShadow,part.renderOrder,!!g.attributes.uv,!!g.attributes.uv2].join('|');
  if(!layouts.has(key))layouts.set(key,[]);
  layouts.get(key).push(part);
 }
 for(const child of root.children)visit(child,Matrix.IdentityReadOnly);
 const point=new Vector3(),normal=new Vector3();
 for(const [material,layouts] of groups)for(const parts of layouts.values()){
  if(parts.length<2)continue;
  const positions=[],normals=[],uv=[],uv2=[],indices=[];
  for(const part of parts){
   const {position:p,normal:n,uv:a,uv2:b}=part.geometry.attributes;
   const base=positions.length/3,inverse=Matrix.Transpose(Matrix.Invert(part.world));
   for(let i=0;i<p.count;i++){
    Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),part.world,point);
    Vector3.TransformNormalFromFloatsToRef(n.getX(i),n.getY(i),n.getZ(i),inverse,normal);
    normal.normalize();
    positions.push(point.x,point.y,point.z);
    normals.push(normal.x,normal.y,normal.z);
    if(a)uv.push(a.getX(i),a.getY(i));
    if(b)uv2.push(b.getX(i),b.getY(i));
   }
   for(const i of part.geometry.index.array)indices.push(base+i);
   part.visible=false;
   part.shadowOnly=true;
  }
  const geometry=groundGeometry(positions,{normals,indices,uv:uv.length?uv:null});
  if(uv2.length)geometry.attributes.uv2=floats(uv2,2);
  const batch=new GroundPart(geometry,material),source=parts[0];
  batch.name='Bjorli static · '+material.name;
  batch.residentProp=true;
  batch.staticShadowParts=parts;
  batch.castShadow=source.castShadow;
  batch.receiveShadow=source.receiveShadow;
  batch.renderOrder=source.renderOrder;
  root.add(batch);
 }
}
