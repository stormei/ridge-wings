import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {createDeckMesh} from './me-deck.js';

// No world-space vertex baking. Identical local poses share a transform and
// an indexed draw until a switch moves, changes layers or is hidden.
function samePose(a,b){
 return a.position.equals(b.position)&&a.quaternion.equals(b.quaternion)&&a.scale.equals(b.scale);
}

export function compatible({members,part,material},valid){
 for(const row of members){
  const o=row.part;
  if(!o.visible||o.material!==material||o.layers.mask!==part.layers.mask||
     o.castShadow!==part.castShadow||o.receiveShadow!==part.receiveShadow||
     o.renderOrder!==part.renderOrder||(o!==part&&!samePose(o,part))||(valid&&!valid(row)))return false;
 }
 return true;
}

export function combine(members){
 const {part,fields}=members[0];
 const count=members.reduce((n,r)=>n+r.fields.position.array.length/3,0);
 const merged={},indices=new (count>65535?Uint32Array:Uint16Array)(members.reduce((n,r)=>n+r.indices.length,0));
 for(const [name,{array,itemSize,normalized}] of Object.entries(fields)){
  merged[name]={array:new array.constructor(count*itemSize),itemSize,normalized,count,version:0};
 }
 let base=0,k=0;
 for(const row of members){
  for(const [name,field] of Object.entries(merged))field.array.set(row.fields[name].array,base*field.itemSize);
  for(const i of row.indices)indices[k++]=base+i;
  base+=row.fields.position.array.length/3;
 }
 // The common shadow and probe packers need CPU position and index spans.
 // Use the very same arrays as the Babylon upload, including exact winding.
 const position=merged.position;
 position.getX=i=>position.array[i*3];
 position.getY=i=>position.array[i*3+1];
 position.getZ=i=>position.array[i*3+2];
 const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
 const point=new Vector3();
 for(let i=0;i<count;i++){
  Vector3.FromArrayToRef(position.array,i*3,point);
  min.minimizeInPlace(point);max.maximizeInPlace(point);
 }
 const box={min,max},center=min.add(max).scaleInPlace(.5);
 let radius2=0;
 for(let i=0;i<count;i++){
  Vector3.FromArrayToRef(position.array,i*3,point);
  radius2=Math.max(radius2,Vector3.DistanceSquared(point,center));
 }
 const sphere={center,radius:Math.sqrt(radius2)};
 const geometry={attributes:merged,index:{array:indices,count:indices.length,version:0},boundingBox:box,
  boundingSphere:sphere,drawRange:{start:0,count:Infinity}};
 const draw={isMesh:true,name:'Me panel · '+part.material.name,geometry,material:part.material,
  matrixWorld:part.matrixWorld,batchSource:part,frustumCulled:true,layers:part.layers,
  renderOrder:part.renderOrder,receiveShadow:part.receiveShadow};
 return {members,part,material:part.material,draw,fields:merged,indices,matrix:Matrix.Identity()};
}

function poseUpdater(deck){
 const parent=Matrix.Identity(),local=Matrix.Identity(),scale=new Vector3(),translation=new Vector3(),rotation=new Quaternion();
 return {
  begin(){Matrix.FromArrayToRef(deck.matrixWorld.elements,0,parent);},
  update(entry,shared){
   const {part}=entry;
   if(shared&&samePose(part,shared.part))entry.world=shared.world;
   else{
    const p=part.position,q=part.quaternion,s=part.scale;
    translation.set(p.x,p.y,p.z);rotation.set(q.x,q.y,q.z,q.w);scale.set(s.x,s.y,s.z);
    Matrix.ComposeToRef(scale,rotation,translation,local);
    entry.world=entry.ownWorld??=Matrix.Identity();
    local.multiplyToRef(parent,entry.world);
   }
   // Residual shadow, batching and light code consumes the absolute pose.
   for(let i=0;i<16;i++)part.matrixWorld.elements[i]=entry.world.m[i];
  }
 };
}

// The original interaction dispatcher owns the control IDs and gestures.
// Intersect unmerged triangles so adjacent buttons stay independently pickable.
function panelPicker(deck,parts,poses){
 const inverse=Matrix.Identity(),ray=Ray.Zero(),a=new Vector3(),b=new Vector3(),c=new Vector3();
 const edge=new Vector3(),normal=new Vector3();
 ray.epsilon=0;
 return (source,mask,hits)=>{
  for(let node=deck;node;node=node.parent)if(!node.visible)return;
  poses.begin();
  const {origin,direction}=source;
  for(const entry of parts.values()){
   const {part,fields,indices}=entry;
   if(!part.visible||!(part.layers.mask&mask)||!part.material.visible)continue;
   poses.update(entry);
   if(!entry.world.determinant())continue;
   entry.world.invertToRef(inverse);
   Vector3.TransformCoordinatesFromFloatsToRef(origin.x,origin.y,origin.z,inverse,ray.origin);
   Vector3.TransformNormalFromFloatsToRef(direction.x,direction.y,direction.z,inverse,ray.direction);
   const factor=ray.direction.length();
   if(!factor)continue;
   ray.direction.scaleInPlace(1/factor);
   const g=part.geometry;
   if(!g.boundingBox)g.computeBoundingBox();
   if(!ray.intersectsBoxMinMax(g.boundingBox.min,g.boundingBox.max))continue;
   const vertices=fields.position.array,side=part.material.side;
   let nearest=Infinity;
   for(let j=0;j<indices.length;j+=3){
    Vector3.FromArrayToRef(vertices,3*indices[j],a);
    Vector3.FromArrayToRef(vertices,3*indices[j+1],b);
    Vector3.FromArrayToRef(vertices,3*indices[j+2],c);
    const hit=ray.intersectsTriangle(a,b,c);
    if(!hit||hit.distance>=nearest)continue;
    if(side!==2){
     b.subtractToRef(a,edge);c.subtractToRef(a,normal);
     Vector3.CrossToRef(edge,normal,normal);
     if((Vector3.Dot(normal,ray.direction)>0)!==(side===1))continue;
    }
    nearest=hit.distance;
   }
   if(nearest<Infinity)hits.push({object:part,distance:nearest/factor});
  }
 };
}

export function createNativePanel(scene,{deck,rows},batchKey){
 const path=new Set(),parts=new Map(),bins=new Map(),groups=[],active=[];
 const original=deck.children.slice(),poses=poseUpdater(deck);
 for(let o=deck;o;o=o.parent)path.add(o);
 let vertices=0,triangles=0;
 for(const row of rows){
  const entry={...row,matrix:Matrix.Identity()};
  const key=batchKey(row.part);
  if(key){
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(entry);
  }
  parts.set(row.part,entry);
 }
 for(const members of bins.values())if(members.length>1){
  const group=combine(members);
  groups.push(group);
  for(const entry of members)entry.group=group;
 }
 // Keep the board, compass card and printed faces on the established
 // material path. Admit the M77 fittings, rigid batches and these controls.
 const control=/^R2_(?:.+_(?:hand|wheel|knob|grip|lever|blade|cap|stop)\d*|(?:acd|v8)-key\d+|cu34-(?:gate|main|prop|start))$/i;
 for(const entry of parts.values()){
  if(!entry.group&&!entry.fixed&&!control.test(entry.part.name)){
   parts.delete(entry.part);
   continue;
  }
  vertices+=entry.fields.position.array.length/3;
  triangles+=entry.indices.length/3;
 }
 const anchor=rows.reduce((best,row)=>row.part.name==='R2_ACD57_fascia'?row:best,rows[0]);
 const shared=parts.get(anchor.part)??parts.values().next().value;
 // Preserve references in the control and material bindings. Remove leaves
 // from the recursive transform, picking and render traversals.
 function dispose(){
  for(const entry of parts.values())entry.mesh?.dispose();
  for(const group of groups)group.mesh?.dispose();
  for(const part of parts.keys())if(!part.parent){if(deck.attach&&deck.node)deck.attach(part);else deck.add(part);}
  const extra=deck.children.filter(o=>!original.includes(o));
  deck.children.splice(0,deck.children.length,...original.filter(o=>o.parent===deck),...extra);
  parts.clear();
 }
 function allocate(entry){
  entry.mesh=createDeckMesh(scene,entry);
  return entry.mesh;
 }
 try{
  for(const group of groups)allocate(group);
  for(const entry of parts.values())if(!entry.group)allocate(entry);
  for(const part of parts.keys())deck.remove(part);
 }catch(error){dispose();throw error;}
 const legacy=new Set(deck.children);
 function traverse(root,visit,draw){
  for(const mesh of active)mesh.isVisible=false;
  active.length=0;
  function emit(entry){
   const mesh=entry.mesh??allocate(entry);
   active.push(mesh);
   draw(entry.draw??entry.part,entry);
  }
  function panel(){
   poses.begin();poses.update(shared);
   for(const group of groups)group.joined=compatible(group);
   for(const child of original){
    const entry=parts.get(child);
    if(!entry){if(child.parent===deck)child.traverseVisible(visit);continue;}
    if(!child.visible||entry.group?.joined)continue;
    if(entry!==shared)poses.update(entry,shared);
    emit(entry);
   }
   // Allow attachments added after panel preparation.
   for(const child of deck.children)if(!legacy.has(child))child.traverseVisible(visit);
   for(const group of groups)if(group.joined){
    poses.update(group,shared);
    emit(group);
   }
  }
  function walk(node){
   if(!node.visible)return;
   visit(node);
   if(node===deck)return panel();
   for(const child of node.children){
    if(path.has(child))walk(child);
    else child.traverseVisible(visit);
   }
  }
  walk(root);
 }
 const axis=new Vector3(0,-.157,1).normalize(),needle=new Quaternion();
 function rotateNeedle(part,angle){
  if(!parts.has(part))return false;
  Quaternion.RotationAxisToRef(axis,angle,needle);
  part.quaternion.set(needle.x,needle.y,needle.z,needle.w);
  return true;
 }
 return {parts,groups,traverse,dispose,rotateNeedle,pick:panelPicker(deck,parts,poses),
  stats:{parts:parts.size,vertices,triangles,batches:groups.length,batched:groups.reduce((n,g)=>n+g.members.length,0)}};
}
