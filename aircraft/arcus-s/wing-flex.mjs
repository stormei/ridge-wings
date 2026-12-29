import {readPoint} from '../../src/aircraft/arcus/arcus-geometry.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
// Visual deformation, driven by simulator physics. Model coordinates: X span, Y up.
// The source GLB also carries portable neutral-control flex morph targets.
export function bindWingFlex(model) {

 const root=.45,tip=10,limitUp=1.2,limitDown=.35,meshes=[];
 model.updateMatrixWorld(true);const modelInv=new Matrix().copyFrom(model.node.getWorldMatrix()).invert();
 model.traverse(o=>{if(!o.isMesh)return;for(const [name,i]of Object.entries(o.morphTargetDictionary??{}))if(name.startsWith('Flex_'))o.morphTargetInfluences[i]=0;const toModel=o.node.getWorldMatrix().multiply(modelInv),p=o.geometry.attributes.position;let selected=false;const mask=new Uint8Array(p.count),v=new Vector3();
 for(let i=0;i<p.count;i++){Vector3.TransformCoordinatesToRef(readPoint(p,i,v),toModel,v);if(Math.abs(v.x)>root&&v.z>-1.5&&v.z<1.5){mask[i]=1;selected=true;}}
 if(!selected)return;o.geometry=o.geometry.clone();const g=o.geometry;
 // Bounds must cover every permitted displacement, including control hinges.
 const morphs=g.morphAttributes;g.morphAttributes={};g.computeBoundingSphere();g.morphAttributes=morphs;
 meshes.push({node:o,mask,position:g.attributes.position.array.slice(),normal:g.attributes.normal.array.slice(),tangent:g.attributes.tangent?.array.slice(),restBounds:g.boundingSphere.radius,matrix:new Matrix(),back:new Matrix()});});
 let left=0,right=0,dirty=false;
 function apply(){if(!dirty&&left===0&&right===0)return;model.updateMatrixWorld(true);modelInv.copyFrom(model.node.getWorldMatrix()).invert();
 for(const p of meshes){
  const o=p.node,g=o.geometry,pa=g.attributes.position,na=g.attributes.normal,ta=g.attributes.tangent;
  o.node.getWorldMatrix().multiplyToRef(modelInv,p.matrix);const m=p.matrix.m;
  if(!p.cache||p.cache.transform.some((v,i)=>Math.abs(v-m[i])>1e-10)){
   p.back.copyFrom(p.matrix).invert();const b=p.back.m;
   const cache={transform:m.slice(),left:new Uint8Array(pa.count),height:new Float64Array(pa.count),slope:new Float64Array(pa.count),normalY:new Float64Array(pa.count),tangentX:ta?new Float64Array(pa.count):null};
   for(let i=0;i<pa.count;i++)if(p.mask[i]){
    const k=i*3,x=m[0]*p.position[k]+m[4]*p.position[k+1]+m[8]*p.position[k+2]+m[12];
    const u=Math.min(1,Math.max(0,(Math.abs(x)-root)/(tip-root)));
    cache.left[i]=x<0?1:0;cache.height[i]=u*u*(6-4*u+u*u)/3;
    cache.slope[i]=(4*u-4*u*u+4*u*u*u/3)/(tip-root)*(x<0?-1:1);
    cache.normalY[i]=b[4]*p.normal[k]+b[5]*p.normal[k+1]+b[6]*p.normal[k+2];
    if(ta)cache.tangentX[i]=m[0]*p.tangent[i*4]+m[4]*p.tangent[i*4+1]+m[8]*p.tangent[i*4+2];
   }
   p.cache=cache;
   g.boundingSphere.radius=p.restBounds+limitUp*Math.hypot(b[4],b[5],b[6]);
  }
  const c=p.cache,b=p.back.m,out=pa.array,nout=na.array,tout=ta?.array;
  for(let i=0;i<pa.count;i++)if(p.mask[i]){
   const k=i*3;
   if(left===0&&right===0){
    out[k]=p.position[k];out[k+1]=p.position[k+1];out[k+2]=p.position[k+2];
    nout[k]=p.normal[k];nout[k+1]=p.normal[k+1];nout[k+2]=p.normal[k+2];
    if(ta){const j=i*4;tout[j]=p.tangent[j];tout[j+1]=p.tangent[j+1];tout[j+2]=p.tangent[j+2];tout[j+3]=p.tangent[j+3];}
    continue;
   }
   const d=c.left[i]?left:right,h=d*c.height[i],s=d*c.slope[i];
   // Inverse transforms cancel for the rest vertex. Only transform the bend.
   out[k]=p.position[k]+b[4]*h;out[k+1]=p.position[k+1]+b[5]*h;out[k+2]=p.position[k+2]+b[6]*h;
   const delta=s*c.normalY[i],nx=p.normal[k]-m[0]*delta,ny=p.normal[k+1]-m[4]*delta,nz=p.normal[k+2]-m[8]*delta;
   const length=Math.hypot(nx,ny,nz)||1;nout[k]=nx/length;nout[k+1]=ny/length;nout[k+2]=nz/length;
   if(ta){const j=i*4,t=s*c.tangentX[i],tx=p.tangent[j]+b[4]*t,ty=p.tangent[j+1]+b[5]*t,tz=p.tangent[j+2]+b[6]*t,length=Math.hypot(tx,ty,tz)||1;tout[j]=tx/length;tout[j+1]=ty/length;tout[j+2]=tz/length;tout[j+3]=p.tangent[j+3];}
  }
  pa.needsUpdate=true;na.needsUpdate=true;if(ta)ta.needsUpdate=true;if(o.morphTargetInfluences)o.morphTargetInfluences.fill(0);
 }dirty=left!==0||right!==0;}
 return {set(l,r=l){if(!Number.isFinite(l)||!Number.isFinite(r))throw Error('Wing flex requires finite tip displacement in metres');const nl=Math.max(-limitDown,Math.min(limitUp,l)),nr=Math.max(-limitDown,Math.min(limitUp,r));if(nl===left&&nr===right)return;left=nl;right=nr;dirty=true;apply();},apply,get state(){return {left_m:left,right_m:right,range_m:[-limitDown,limitUp],meshes:meshes.length};}};
}
