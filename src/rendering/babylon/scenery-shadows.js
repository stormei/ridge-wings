import {m74,m79} from '../../scenery/bjorli/field-features.js';
// Static scenery is in airport metres. The aircraft's sun generator moves
// into the cockpit frame, so its depth texture cannot cover the apron.
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

const size=1024;
const depthSpan=1792;

// The two spheres cover every head direction. Snapping in light space keeps
// the projected texels fixed to the ground even when the camera banks.
export function sceneryProjection(eye,direction,radius){
 const sun=new Vector3(-direction.x,-direction.y,-direction.z).normalize();
 const right=new Vector3(sun.z,0,-sun.x);
 if(right.lengthSquared()<1e-8)right.set(1,0,0);
 right.normalize();
 const up=Vector3.Cross(sun,right);
 const dotEye=v=>v.x*eye.x+v.y*eye.y+v.z*eye.z;
 const snap=v=>-Math.round(dotEye(v)*size/(2*radius))*2/size;
 return Matrix.FromValues(
  right.x/radius,up.x/radius,sun.x/depthSpan,0,
  right.y/radius,up.y/radius,sun.y/depthSpan,0,
  right.z/radius,up.z/radius,sun.z/depthSpan,0,
  snap(right),snap(up),.5-dotEye(sun)/depthSpan,1);
}

const vertexSource=`
attribute position:vec3f;
uniform lightProjection:mat4x4f;
@vertex fn main(input:VertexInputs)->FragmentInputs {
 vertexOutputs.position=uniforms.lightProjection*vec4f(vertexInputs.position,1.);
}`;
const fragmentSource=`
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 fragmentOutputs.color=vec4f(0.);
}`;

export const sceneryShadowWGSL=`
var sceneryNearDepth:texture_depth_2d;
var sceneryNearDepthSampler:sampler_comparison;
var sceneryFarDepth:texture_depth_2d;
var sceneryFarDepthSampler:sampler_comparison;
fn sceneryTransmission(p:vec3f,n:vec3f)->f32{
 let eye=uniforms.sceneryEye;
 let d=distance(p,eye.xyz);
 if(eye.w<=0.||d>=600.){return 1.;}
 // A normal offset reduces grazing acne. In reverse Z the receiver bias
 // is positive. Preserve sky fill and fade out the sun occlusion at 600 m.
 var visibility=1.;
 if(d>115.){
  let q=uniforms.sceneryFar*vec4f(p+n*.78,1.);
  visibility=textureSampleCompareLevel(sceneryFarDepth,sceneryFarDepthSampler,q.xy*.5+.5,q.z+.34/${depthSpan}.);
 }
 if(d<150.){
  // Reduce separation under wheels and fittings on upward-facing
  // receivers. Keep the larger bias on steep faces and distant ground.
  ${m74?'let nearBias=mix(.34,.17,smoothstep(.78,.97,n.y)*(1.-smoothstep(40.,110.,d)));':'let nearBias=.34;'}
  let q=uniforms.sceneryNear*vec4f(p+n*nearBias,1.);
  let uv=q.xy*.5+.5;
  let z=q.z+.11/${depthSpan}.;
  // Combine each pair of cubic B-spline weights into a bilinear PCF
  // coordinate. The kernel's variance stays at 1/3 texel² per axis
  // as the receiver crosses the light grid. Compare before filtering.
  let texel=uv*${size}.-.5;
  let t=fract(texel);
  let a=1.-t;
  let first=a*a*a/6.;
  let last=t*t*t/6.;
  let left=first+(4.+t*t*(3.*t-6.))/6.;
  let right=1.-left;
  let base=floor(texel)+.5;
  let lo=(base-first/left)/${size}.;
  let hi=(base+1.+last/right)/${size}.;
  let row0=mix(textureSampleCompareLevel(sceneryNearDepth,sceneryNearDepthSampler,lo,z),
   textureSampleCompareLevel(sceneryNearDepth,sceneryNearDepthSampler,vec2f(hi.x,lo.y),z),right.x);
  let row1=mix(textureSampleCompareLevel(sceneryNearDepth,sceneryNearDepthSampler,vec2f(lo.x,hi.y),z),
   textureSampleCompareLevel(sceneryNearDepth,sceneryNearDepthSampler,hi,z),right.x);
  visibility=mix(mix(row0,row1,right.y),visibility,smoothstep(115.,150.,d));
 }
 ${m79?'visibility*=.48+.52*visibility;':''}
 return mix(1.,visibility,eye.w*(1.-smoothstep(480.,600.,d)));
}`;

// Pack only position/index streams. Hundreds of finishes on the parked
// gliders and buildings collapse into one opaque draw per cascade.
// Include offscreen casters and leave an extra 300 m for low sun.
export function packSceneryCasters(groups,eye,shareTile,cache){
 const entries=[],instance=Matrix.Identity(),parent=Matrix.Identity(),world=Matrix.Identity();
 const center=new Vector3();
 let vertices=0,count=0;
 function add(g,source){
  if(!g.boundingSphere)g.computeBoundingSphere();
  const local=g.boundingSphere.center,m=world.m;
  Vector3.TransformCoordinatesFromFloatsToRef(local.x,local.y,local.z,world,center);
  // Same conservative maximum axis scale for non-uniform instances.
  const radius=g.boundingSphere.radius*Math.sqrt(Math.max(
   m[0]**2+m[1]**2+m[2]**2,m[4]**2+m[5]**2+m[6]**2,m[8]**2+m[9]**2+m[10]**2));
  if(radius<.16||(center.x-eye.x)**2+(center.y-eye.y)**2+(center.z-eye.z)**2>(900+radius)**2)return;
  if(source&&shareTile?.(source))return;
  const p=g.attributes.position;
  entries.push({p,index:g.index,world:world.clone()});
  vertices+=p.count;
  count+=g.index?.count??p.count;
 }
 function addStatic(source){
  Matrix.FromArrayToRef(source.matrixWorld.elements,0,world);
  add(source.geometry,source);
 }
 function collectGround(part,base){
  if(!part.visible&&!part.shadowOnly)return;
  part.updateWorld(base);
  if(part.geometry&&!part.staticShadowParts&&part.castShadow&&!part.material.transparent&&!part.material.alphaTest){
   world.copyFrom(part.world);
   add(part.geometry,part);
  }
  for(const child of part.children)collectGround(child,part.world);
 }
 for(const group of groups){
  if(group.world&&group.ownerList!=='transportParts'){
   const elements=group.parent?.matrixWorld?.elements;
   if(elements)Matrix.FromArrayToRef(elements,0,parent);
   else Matrix.IdentityToRef(parent);
   collectGround(group,parent);
   continue;
  }
  group.traverseVisible(o=>{
  if(o.airfieldParts){
   Matrix.FromArrayToRef(o.matrixWorld.elements,0,parent);
   for(const part of o.airfieldParts)collectGround(part,parent);
  }
  for(const part of o.buildingParts??[]){
   if(!part.visible||!part.castShadow)continue;
   if(o.world)parent.copyFrom(o.world);
   else Matrix.FromArrayToRef(o.matrixWorld.elements,0,parent);
   part.updateWorld(parent);
   if(!part.instances){
    world.copyFrom(part.world);
    add(part.geometry,part);
   }else for(let i=0;i<part.count;i++){
    Matrix.FromArrayToRef(part.instances.array,16*i,instance);
    instance.multiplyToRef(part.world,world);
    add(part.geometry);
   }
  }
  if(!o.isMesh||!o.castShadow||o.isSkinnedMesh||o.material.transparent||o.material.transmission>0||
     o.material.alphaTest||o.material.visible===false)return;
  if(o.staticShadowParts){
   for(const part of o.staticShadowParts)addStatic(part);
   return;
  }
  if(!o.isInstancedMesh){addStatic(o);return;}
  Matrix.FromArrayToRef(o.matrixWorld.elements,0,parent);
  for(let i=0;i<o.count;i++){
   Matrix.FromArrayToRef(o.instanceMatrix.array,16*i,instance);
   instance.multiplyToRef(parent,world);
   add(o.geometry);
  }
  });
 }
 // Club geometry is expensive to pack. Retain the GPU proxy while the
 // actual selected positions, indices and transforms are unchanged, even
 // when a regional tile or 180 m travel triggered the check.
 if(cache){
  const old=cache.entries;
  if(old?.length===entries.length&&entries.every(({p,index,world},i)=>{
   const item=old[i];
   return item.p===p&&item.index===index&&item.world.equals(world)&&
    item.positionsVersion===(p.data??p).version&&item.indexVersion===index?.version;
  }))return null;
  for(const e of entries){
   e.positionsVersion=(e.p.data??e.p).version;
   e.indexVersion=e.index?.version;
  }
  cache.entries=entries;
 }
 const positions=new Float32Array(vertices*3),indices=new Uint32Array(count);
 const point=new Vector3();
 let base=0,k=0;
 for(const {p,index,world} of entries){
  for(let j=0;j<p.count;j++){
   Vector3.TransformCoordinatesFromFloatsToRef(p.getX(j),p.getY(j),p.getZ(j),world,point);
   point.toArray(positions,(base+j)*3);
  }
  if(index)for(let j=0;j<index.count;j++)indices[k++]=base+index.getX(j);
  else for(let j=0;j<p.count;j++)indices[k++]=base+j;
  base+=p.count;
 }
 return {positions,indices,count:entries.length};
}

// Use the forest's unique shadow rows rather than duplicated LODs. A
// tapered six-vertex crown replaces the long flat decal on the near map.
export function packShadowTrees(pages,eye){
 // Count first to avoid growing and copying two large JS arrays when
 // flying past a forest. The output is uploaded as a single typed stream.
 let count=0;
 for(const page of pages){
  const g=page.geometry,u=page.material.uniforms;
  const {array:a,stride}=g.attributes.baseHeight.data;
  for(let i=0;i<g.instanceCount*stride;i+=stride){
   const d2=(a[i]-eye.x)**2+(a[i+1]+a[i+3]*u.growth.value*.5-eye.y)**2+(a[i+2]-eye.z)**2;
   if(d2<=205**2&&a[i+11]<=.96*u.density.value)count++;
  }
 }
 const positions=new Float32Array(count*18),indices=new Uint32Array(count*24);
 let v=0,at=0;
 for(const page of pages){
  const g=page.geometry,u=page.material.uniforms;
  const {array:a,stride}=g.attributes.baseHeight.data;
  const growth=u.growth.value;
  for(let i=0;i<g.instanceCount*stride;i+=stride){
   const x=a[i],y=a[i+1],z=a[i+2],h=a[i+3]*growth;
   const d2=(x-eye.x)**2+(y+h*.5-eye.y)**2+(z-eye.z)**2;
   if(d2>205**2||a[i+11]>.96*u.density.value)continue;
   const r=a[i+4]*growth*.42,mid=y+h*(a[i+6]<2?.36:.63);
   const k=v/3;
   positions.set([x,y,z,x,y+h,z,x+r,mid,z,x,mid,z+r,x-r,mid,z,x,mid,z-r],v);
   v+=18;
   for(let j=0;j<4;j++){
    const b=k+2+j,c=k+2+(j+1)%4;
    indices[at++]=k;indices[at++]=b;indices[at++]=c;
    indices[at++]=k+1;indices[at++]=c;indices[at++]=b;
   }
  }
 }
 return {positions,indices,count};
}

function cascade(scene,radius){
 const name='Scenery sun '+radius;
 const target=new RenderTargetTexture(name,size,scene,{generateDepthBuffer:false,format:Constants.TEXTUREFORMAT_RED});
 target.createDepthStencilTexture(Constants.GREATER,true);
 target.anisotropicFilteringLevel=1;
 target.wrapU=target.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 target.refreshRate=RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
 target.renderParticles=false;
 target.renderList=[];
 scene.flightGraph?.register(target,'shadow');
 scene.customRenderTargets.push(target);
 const material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource},{
  attributes:['position'],uniforms:['lightProjection'],shaderLanguage:ShaderLanguage.WGSL
 });
 material.backFaceCulling=false;
 const center=new Vector3();
 let projection=Matrix.Identity();
 function refresh(eye,light,meshes){
  center.copyFrom(eye);
  projection=sceneryProjection(eye,light,radius);
  material.setMatrix('lightProjection',projection);
  target.renderList=meshes.slice();
  // Reassigning the same pass material drops Babylon's cached draw.
  for(const mesh of meshes){
   if(mesh.getMaterialForRenderPass(target.renderPassId)!==material)target.setMaterialForRendering(mesh,material);
  }
  target.resetRefreshCounter();
 }
 return {target,material,center,refresh,get projection(){return projection;},dispose(){
  target.dispose();material.dispose();
 }};
}

export function createSceneryShadows(scene,canvas,geometryLibrary,surfaces){
 const data=canvas.dataset;
 if(new URLSearchParams(globalThis.location?.search).get('sceneryshadows')==='0'){
  data.sceneryShadows='off';
  return {update(){},dispose(){}};
 }
 const near=cascade(scene,176),far=cascade(scene,704);
 const light=new Vector3(),eye=new Vector3(),packedAt=new Vector3();
 const state=scene.sceneryShadows={near,far,eye,power:0,trees:0};
 const revisions=new Map(),groups=[],pages=[];
 const clubCache={};
 const treeState=[];
 let club,buildings,forest,lastCheck=-Infinity,updates=0,initialized=false;
 // Babylon 9.40 clears only the primary material's meshMap on disposal.
 // Clear pass overrides first, then retire the empty numeric keys as well.
 function retire(proxy){
  if(!proxy)return;
  const {mesh}=proxy;
  for(const {target} of [near,far]){
   if(mesh.getMaterialForRenderPass(target.renderPassId))target.setMaterialForRendering(mesh,undefined);
  }
  mesh.dispose();
  for(const {material} of [near,far]){
   if(material.meshMap?.[mesh.uniqueId]===undefined)delete material.meshMap?.[mesh.uniqueId];
  }
 }
 function shadowMesh(name){
  const mesh=new Mesh(name,scene);
  mesh.isPickable=false;
  mesh.layerMask=0x10000000;
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.material=near.material;
  return mesh;
 }
 function proxy(name,batch){
  if(!batch.count)return;
  const mesh=shadowMesh(name);
  mesh.setVerticesData('position',batch.positions,false,3);
  mesh.setIndices(batch.indices);
  mesh.freezeWorldMatrix();
  return {mesh,count:batch.count};
 }
 // Regional houses already form one world-space mesh per tile. The depth
 // shader reads world coordinates directly, so only share identity meshes.
 // A separate draw object keeps offscreen casters independent of eye culling.
 const tiles=new Map(),tileWorld=Matrix.Identity();
 let generation=0;
 function shareTile(source){
  if(!geometryLibrary||source.name!=='REGIONAL_BUILDINGS')return false;
  if(source.world)tileWorld.copyFrom(source.world);
  else Matrix.FromArrayToRef(source.matrixWorld.elements,0,tileWorld);
  if(!tileWorld.isIdentity())return false;
  let proxy=tiles.get(source);
  if(!proxy){
   proxy={mesh:shadowMesh('Scenery houses')};
   tiles.set(source,proxy);
  }
  if(source.world)surfaces.shareGeometry(proxy.mesh,source);
  else if(!geometryLibrary.sync(proxy.mesh,source))return false;
  if(!proxy.mesh.isWorldMatrixFrozen)proxy.mesh.freezeWorldMatrix();
  proxy.generation=generation;
  return true;
 }
 function update(root,camera,direction,forests){
  eye.set(camera.position.x,camera.position.y,camera.position.z);
  groups.length=pages.length=0;
  for(const group of root.children){
   if(!group.visible)continue;
   if(group.userData.sceneryShadowRevision)groups.push(group);
   for(const part of group.airfieldParts??[]){
    if(part.visible&&part.userData.sceneryShadowRevision)groups.push(part);
   }
  }
  for(const group of root.airfieldParts??[]){
   if(group.visible&&group.userData.sceneryShadowRevision)groups.push(group);
  }
  if(root.transportParts)for(const group of root.transportParts){
   if(!group.visible||!group.userData.sceneryShadowRevision)continue;
   Matrix.FromArrayToRef(root.matrixWorld.elements,0,tileWorld);
   group.updateWorld(tileWorld);
   groups.push(group);
  }
  if(forests)for(const page of forests.shadowPages(root))pages.push(page);
  const active=direction.y<-.025&&(groups.length>0||pages.length>0);
  state.power=active?Math.min(.94,(-direction.y-.025)*8):0;
  if(!active){
   if(data.sceneryShadows!=='idle')data.sceneryShadows='idle';
   initialized=false;state.trees=0;
   return;
  }
  const solarChange=!initialized||
   (light.x-direction.x)**2+(light.y-direction.y)**2+(light.z-direction.z)**2>1e-6;
  const changed=revisions.size!==groups.length||groups.some(g=>revisions.get(g)!==g.userData.sceneryShadowRevision);
  const rebuild=changed||Vector3.DistanceSquared(packedAt,eye)>180**2;
  if(rebuild){
   revisions.clear();
   for(const g of groups)revisions.set(g,g.userData.sceneryShadowRevision);
   packedAt.copyFrom(eye);
   retire(buildings);
   generation++;
   const airfield=groups.find(g=>g.userData.cacheAirfieldCasters);
   if(airfield){
    const packed=packSceneryCasters([airfield],eye,null,clubCache);
    if(packed){
     retire(club);
     club=proxy('Scenery club',packed);
    }
   }else if(clubCache.entries){
    retire(club);
    club=clubCache.entries=undefined;
   }
   const other=airfield?groups.filter(g=>g!==airfield):groups;
   buildings=proxy('Scenery structures',packSceneryCasters(other,eye,shareTile));
   for(const [source,tile] of tiles){
    if(tile.generation===generation)continue;
    retire(tile);tiles.delete(source);
   }
  }
  const now=performance.now();
  const farTravel=Vector3.DistanceSquared(far.center,eye),nearTravel=Vector3.DistanceSquared(near.center,eye);
  const farChanged=solarChange||rebuild||farTravel>80**2;
  let nearChanged=solarChange||rebuild||nearTravel>18**2;
  // The sampled ranges are 150 m and 600 m inside 176 m and 704 m maps.
  // Reuse them for one upload frame only inside the remaining margin.
  if(!solarChange&&!rebuild&&(nearChanged||farChanged)&&nearTravel<22**2&&farTravel<96**2&&
     scene.flightBudget?.deferMovingShadows())return;
  if(nearChanged||now-lastCheck>450){
   lastCheck=now;
   // Density and growth can change without a buffer upload. Compare the
   // exact inputs to packShadowTrees on the existing 450 ms cadence so
   // adaptive density easing cannot rebuild the near atlas every frame.
   let dirty=treeState.length!==pages.length;
   treeState.length=pages.length;
   for(let i=0;i<pages.length;i++){
    const {geometry:g,material:{uniforms:u}}=pages[i];
    const version=g.attributes.baseHeight.data.version;
    const previous=treeState[i]??={};
    if(previous.id===g.id&&previous.version===version&&previous.count===g.instanceCount&&
       previous.growth===u.growth.value&&previous.density===u.density.value)continue;
    previous.id=g.id;previous.version=version;previous.count=g.instanceCount;
    previous.growth=u.growth.value;previous.density=u.density.value;
    dirty=true;
   }
   if(dirty||nearChanged){
    // A change in distant tree pages must not redraw the airfield.
    const crowns=packShadowTrees(pages,eye);
    if(forest||crowns.count){
     retire(forest);
     forest=proxy('Scenery crowns',crowns);
     nearChanged=true;
    }
   }
  }
  state.trees=forest?.count??0;
  if(!club&&!buildings&&!forest&&!tiles.size)state.power=0;
  if(!nearChanged&&!farChanged)return;
  initialized=true;
  if(solarChange)light.set(direction.x,direction.y,direction.z);
  const draws=buildings?[buildings.mesh]:[];
  if(club)draws.push(club.mesh);
  for(const tile of tiles.values())draws.push(tile.mesh);
  if(farChanged)far.refresh(eye,light,draws);
  if(nearChanged)near.refresh(eye,light,forest?[...draws,forest.mesh]:draws);
  data.sceneryShadows='2x'+size;
  data.sceneryCasters=String((club?.count??0)+(buildings?.count??0)+tiles.size+state.trees);
  data.sceneryShadowTrees=String(state.trees);
  data.sceneryShadowUpdates=String(++updates);
  return true;
 }
 return {update,dispose(){
  retire(buildings);retire(forest);retire(club);clubCache.entries=undefined;
  for(const tile of tiles.values())retire(tile);
  tiles.clear();
  near.dispose();far.dispose();
  delete scene.sceneryShadows;
 }};
}
