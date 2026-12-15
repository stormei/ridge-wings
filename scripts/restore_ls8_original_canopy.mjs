// Restore only glazing in the current GLB; preserve all other cockpit work.
// Source: bundled GPL FlightGear LS8 Models/ls8.ac. Run from the project root.
import fs from 'node:fs';
import * as THREE from 'three';
const source='assets/source/flightgear-ls8/Models/ls8.ac';
const target='public/models/sailplane/ls8-flightgear.glb';
const names=['canopy.glass','canopy.glass.int','canopy.window','canopy.window.int','canopy.window.small_window','canopy.window.small_window.int'];
const lines=fs.readFileSync(source,'utf8').split(/\r?\n/);let cursor=lines.findIndex(s=>s.startsWith('OBJECT '));
const originals=new Map();
function read(parent=new THREE.Vector3()){
 const node={positions:[],faces:[],location:new THREE.Vector3()};cursor++;
 while(cursor<lines.length){const line=lines[cursor++];
  if(line.startsWith('name '))node.name=JSON.parse(line.slice(5));
  else if(line.startsWith('loc '))node.location.fromArray(line.slice(4).split(/\s+/).map(Number));
  else if(line.startsWith('rot '))throw new Error('Unexpected AC rotation; add transform support before restoring');
  else if(line.startsWith('numvert ')){for(let n=Number(line.slice(8));n--;){node.positions.push(lines[cursor++].trim().split(/\s+/).map(Number));}}
  else if(line.startsWith('numsurf ')){for(let n=Number(line.slice(8));n--;){const flags=parseInt(lines[cursor++].split(' ')[1],16);cursor++;const count=Number(lines[cursor++].split(' ')[1]);const refs=[];for(let j=0;j<count;j++)refs.push(lines[cursor++].trim().split(/\s+/).map(Number));if((flags&15)===0&&count>=3)node.faces.push(refs);}}
  else if(line.startsWith('kids ')){node.location.add(parent);if(names.includes(node.name))originals.set(node.name,node);for(let n=Number(line.slice(5));n--;)read(node.location);return;}
 }
}
read();if(originals.size!==6)throw new Error('Missing source glazing');
const old=fs.readFileSync(target),jsonLength=old.readUInt32LE(12),doc=JSON.parse(old.subarray(20,20+jsonLength));
if(names.every(name=>doc.nodes.find(n=>n.name===name)?.extras?.flightline_original_canopy)){console.log('Original canopy already restored; no change.');process.exit(0);}
const oldBin=old.subarray(28+jsonLength,28+jsonLength+doc.buffers[0].byteLength);
let size=oldBin.length;const chunks=[oldBin];
function attribute(values,type){const padding=(4-size%4)%4;if(padding){chunks.push(Buffer.alloc(padding));size+=padding;}
 const data=new Float32Array(values),bytes=Buffer.from(data.buffer),view=doc.bufferViews.length;
 doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:bytes.length,target:34962});chunks.push(bytes);size+=bytes.length;
 const components=type==='VEC3'?3:2,accessor={bufferView:view,componentType:5126,count:values.length/components,type};
 if(type==='VEC3'){accessor.min=[0,1,2].map(i=>Math.min(...values.filter((_,j)=>j%3===i)));accessor.max=[0,1,2].map(i=>Math.max(...values.filter((_,j)=>j%3===i)));}
 doc.accessors.push(accessor);return doc.accessors.length-1;}
for(const name of names){const src=originals.get(name),node=doc.nodes.find(n=>n.name===name);if(!node)throw new Error(`Missing GLB node ${name}`);
 if(node.matrix||node.translation||node.rotation||node.scale)throw new Error(`Unexpected transform on ${name}`);
 const points=src.positions.map(p=>new THREE.Vector3(-p[2]-src.location.z,p[1]+src.location.y,p[0]+src.location.x));
 const triangles=[];
 for(const refs of src.faces){const vertices=refs.map(r=>points[r[0]]),normal=new THREE.Vector3();
  for(let j=0;j<vertices.length;j++){const a=vertices[j],b=vertices[(j+1)%vertices.length];normal.x+=(a.y-b.y)*(a.z+b.z);normal.y+=(a.z-b.z)*(a.x+b.x);normal.z+=(a.x-b.x)*(a.y+b.y);}
  const axis=[Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)].indexOf(Math.max(Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)));
  const axes=[0,1,2].filter(i=>i!==axis);const polygon=vertices.map(v=>new THREE.Vector2(v.getComponent(axes[0]),v.getComponent(axes[1])));
  for(const tri of THREE.ShapeUtils.triangulateShape(polygon,[])){
   const ids=tri.map(i=>refs[i][0]);const cross=new THREE.Vector3().subVectors(points[ids[1]],points[ids[0]]).cross(new THREE.Vector3().subVectors(points[ids[2]],points[ids[0]]));
   if(cross.dot(normal)<0)[ids[1],ids[2]]=[ids[2],ids[1]];
   triangles.push(ids);
  }
 }
 const normals=points.map(()=>new THREE.Vector3());for(const t of triangles){const n=new THREE.Vector3().subVectors(points[t[1]],points[t[0]]).cross(new THREE.Vector3().subVectors(points[t[2]],points[t[0]]));for(const i of t)normals[i].add(n);}normals.forEach(n=>n.normalize());
 // Detail UVs retain the lightweight shader's pane islands; no vertex moves.
 const small=name.includes('small_window'),main=name.startsWith('canopy.glass'),axes=main?[0,2]:[2,1],tile=main?[.02,.02,.70,.96]:small?[.74,.02,.24,.45]:[.74,.53,.24,.45];
 const bounds=new THREE.Box3().setFromPoints(points),span=bounds.getSize(new THREE.Vector3());
 const position=[],normal=[],uv=[];for(const t of triangles)for(const i of t){position.push(...points[i].toArray());normal.push(...normals[i].toArray());uv.push(...axes.map((a,j)=>tile[j]+tile[j+2]*(points[i].getComponent(a)-bounds.min.getComponent(a))/Math.max(span.getComponent(a),1e-6)));}
 const material=doc.meshes[node.mesh].primitives[0].material;
 node.mesh=doc.meshes.length;doc.meshes.push({name:`${name}_original_flightgear`,primitives:[{attributes:{POSITION:attribute(position,'VEC3'),NORMAL:attribute(normal,'VEC3'),TEXCOORD_0:attribute(uv,'VEC2')},material,mode:4}]});
 node.extras={...node.extras,flightline_canopy_closed_shell:false,flightline_original_canopy:true};delete node.extras.flightline_canopy_wall_m;delete node.extras.flightline_canopy_masks;
 console.log(`${name}: restored ${points.length} original vertices, ${triangles.length} triangles`);
}
doc.buffers[0].byteLength=size;const json=Buffer.from(JSON.stringify(doc));const jp=Buffer.alloc((4-json.length%4)%4,32),bp=Buffer.alloc((4-size%4)%4);const bin=Buffer.concat([...chunks,bp]);const header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+jp.length+bin.length,8);jh.writeUInt32LE(json.length+jp.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
fs.writeFileSync(target,Buffer.concat([header,jh,json,jp,bh,bin]));
