import {createMeCasters} from './master-casters.js';
import {Mesh,Object3D,Scene} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Only combine rigid siblings in the very same coordinate system. Positions,
// normals, UVs, colours and baked lighting stay bit-for-bit in part space.
// Keep the original meshes for cockpit picking, animations, reflection capture
// and the ground-shadow model. The batches exist in the scene only during a
// synchronous colour + shadow draw or during a motor mirror draw.
function eligible(o){
 const m=o.material,g=o.geometry;
 return o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&
  !o.children.length&&!o.morphTargetInfluences&&!o.customDepthMaterial&&!o.customDistanceMaterial&&
  o.matrixAutoUpdate&&o.matrixWorldAutoUpdate&&o.frustumCulled&&
  o.onBeforeRender===Object3D.prototype.onBeforeRender&&o.onAfterRender===Object3D.prototype.onAfterRender&&
  o.onBeforeShadow===Object3D.prototype.onBeforeShadow&&o.onAfterShadow===Object3D.prototype.onAfterShadow&&
  m.isMeshStandardMaterial&&!m.transparent&&!m.transmission&&!m.displacementMap&&!m.alphaTest&&
  g.index&&g.drawRange.start===0&&g.drawRange.count===Infinity&&
  Object.values(g.attributes).every(a=>a.isBufferAttribute&&!a.isInterleavedBufferAttribute);
}
// A colour batch has one representative mesh in the Babylon reflection
// pass. Never combine visible interior parts with excluded exterior parts.
export function reflectsInMeCockpit(mesh){
 return !!mesh.userData.as33MeReflectionSurface||
  /^(Inner frame|Canopy catch|Canopy surround|Vent \| polished)/.test(mesh.userData.name??'');
}
function signature(mesh){
 const attrs=Object.entries(mesh.geometry.attributes).map(([name,a])=>[name,a.itemSize,a.normalized,a.array.constructor.name,a.gpuType].join(':'));
 return [mesh.parent.id,mesh.material.id,mesh.position.toArray(),mesh.quaternion.toArray(),
  mesh.scale.toArray(),mesh.renderOrder,mesh.receiveShadow,mesh.userData.foregroundCastsShadow,reflectsInMeCockpit(mesh),attrs.sort()].join('|');
}
export function meBatchKey(part){return eligible(part)?signature(part):null;}
function samePose(a,b){
 return a.position.equals(b.position)&&a.quaternion.equals(b.quaternion)&&a.scale.equals(b.scale);
}

export function createMeBatches(root,aircraft=null){
 const groups=new Map(),batches=[];
 root.traverse(o=>{
  const id=meBatchKey(o);
  if(!id)return;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(o);
 });
 for(const originals of groups.values()){
  if(originals.length<2)continue;
  const source=originals[0],parent=source.parent;
  const geometry=mergeGeometries(originals.map(o=>o.geometry));
  if(!geometry)continue;
  geometry.computeBoundingSphere();
  const proxy=new Mesh(geometry,source.material);
  proxy.name='Me render batch · '+source.material.name;
  proxy.matrixAutoUpdate=false;
  // The Babylon shadow and motor-mirror lists follow the source object.
  proxy.batchSource=source;
  proxy.renderOrder=source.renderOrder;
  proxy.receiveShadow=source.receiveShadow;
  const positions=originals.map(part=>part.geometry.attributes.position);
  const versions=positions.map(a=>a.version);
  batches.push({parent,source,originals,positions,versions,proxy});
 }
 // Three keys the light layout and program cache by scene. Reusing the
 // world scene for the seven cockpit lights invalidates that layout twice
 // every frame. Borrow its already positioned objects without reparenting.
 const cabin=new Scene(),casters=createMeCasters(root);
 let lightRoots=null;
 function render(renderer,world,camera,{mirror=false,glass=false,background=null}={}){
  cabin.environment=world.environment;cabin.environmentIntensity=world.environmentIntensity;
  cabin.environmentRotation.copy(world.environmentRotation);
  cabin.background=world.background;cabin.fog=world.fog;
  cabin.matrixWorldAutoUpdate=mirror&&world.matrixWorldAutoUpdate;
  // Keep the original layer masks, ordering and parent chains, including
  // external lights and targets. Only Three's per-scene state is separate.
  const children=cabin.children;
  if(background)children.push(background);
  // Flightline reserves layers 1 and 2 for the aircraft and its lights.
  // Three tests the layer on every descendant, including hidden terrain
  // tiles. Borrow only the aircraft and matching scene roots for these
  // passes. Retain nested light rigs even when their parent is world-only.
  if(aircraft?.parent===world&&root.parent===aircraft&&
     (camera.layers.mask===2||camera.layers.mask===4)){
   if(!lightRoots){
    lightRoots=new Set();
    for(const branch of world.children){
     if(branch===aircraft||!branch.children.length)continue;
     branch.traverse(o=>{if(o.layers.mask&6)lightRoots.add(branch);});
    }
   }
   for(const branch of world.children){
    if(branch===aircraft||branch.layers.test(camera.layers)||lightRoots.has(branch))children.push(branch);
   }
  }else children.push(...world.children);
  try{
   const renderLayer=()=>renderer.render(cabin,camera);
   if(glass)return renderLayer();
   if(mirror)return draw(renderLayer);
   return draw(()=>casters.draw(renderer,cabin,camera,renderLayer));
  }finally{children.length=0;}
 }
 const active=[];
 function draw(render){
  if(active.length)return render();
  try{
   for(const group of batches){
    const {source,originals,parent,proxy}=group;
    // A toggle may start aligned and then turn or disappear. Fall back for
    // the entire group in that frame, including in both dynamic shadow maps.
    let compatible=true;
    for(let i=0;i<originals.length;i++){
     const part=originals[i],position=part.geometry.attributes.position;
     // CPU wing flex can update vertices without changing a part's pose.
     if(position!==group.positions[i]||position.version!==group.versions[i]||!part.visible||part.parent!==parent||part.material!==proxy.material||
        part.layers.mask!==source.layers.mask||part.castShadow!==source.castShadow||
        part.receiveShadow!==proxy.receiveShadow||!samePose(part,source)){
      compatible=false;break;
     }
    }
    if(!compatible)continue;
    proxy.castShadow=source.castShadow;proxy.layers.mask=source.layers.mask;
    proxy.matrix.compose(source.position,source.quaternion,source.scale);
    // The main cockpit pass has frozen scene matrices. The mirror updates
    // the scene normally, so supply both the current and local transforms.
    proxy.matrixWorld.copy(source.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
    active.push(group);
    for(const part of originals)part.visible=false;
    parent.add(proxy);
   }
   return render();
  }finally{
   while(active.length){
    const {proxy,originals,parent}=active.pop();
    parent.remove(proxy);
    for(const part of originals)part.visible=true;
   }
  }
 }
 return {draw,render,dispose(){casters.dispose();for(const {proxy} of batches)proxy.geometry.dispose();batches.length=0;}};
}
