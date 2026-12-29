import {isFlightPBR} from './flight-surface.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';

// Revision 15 fixed fittings used by M77 and retained in the wider M78 panel.
const fittings=new Set([
 'ACD57 fascia','ACD57 LCD reveal','ACD57 seat','LX9070 fascia','LX9070 reveal','LX9070 slot floor',
 'CU34 case','CU34 faceplate','CU34 screen back','V8 side rail','Compass gasket','Compass lower cover',
 'Button ferrule','Button rim','Button seat','Button shadow','Selector ferrule','Selector socket',
 'Isolator barrel','Isolator collar','Isolator seal','Toggle washer','Glare hood','Hood cheek',
 'Latch axle','Latch bearing','Latch infill','Latch lower lip','Latch shoe','Hex socket','Lining socket','Tool recess'
]);
const semantics={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',COLOR_0:'color',TANGENT:'tangent'};
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};

// Reuse the already fetched BIN views. No second request, loader, coordinate
// conversion or glTF material interpretation. Reject unfamiliar layouts.
async function readField(parser,id,expected){
 const a=parser.json.accessors[id],Type=types[a.componentType],size=sizes[a.type];
 const view=parser.json.bufferViews[a.bufferView];
 if(!expected||!Type||a.sparse||!view||view.byteStride&&view.byteStride!==size*Type.BYTES_PER_ELEMENT||
    size!==expected.itemSize||a.count!==expected.count||!!a.normalized!==expected.normalized)return null;
 const bytes=parser.readView?await parser.readView(a.bufferView):await parser.getDependency('bufferView',a.bufferView);
 const array=ArrayBuffer.isView(bytes)?new Type(bytes.buffer,bytes.byteOffset+(a.byteOffset??0),a.count*size):new Type(bytes,a.byteOffset??0,a.count*size);
 // A model preparation step may have modified or replaced a field.
 if(expected.array.constructor!==Type||expected.array.length!==array.length)return null;
 for(let i=0;i<array.length;i++)if(array[i]!==expected.array[i])return null;
 return {array,itemSize:size,normalized:!!a.normalized};
}

async function primitiveData(parser,part,full){
 const link=part.gltfNode!=null?{nodes:part.gltfNode}:parser.associations?.get(part),g=part.geometry,m=part.material;
 if(!link||part.children.length||!part.isMesh||part.isSkinnedMesh||part.isInstancedMesh||
    part.morphTargetInfluences||!isFlightPBR(m)||m.transparent||m.alphaTest||m.transmission||
    m.displacementMap||m.userData.wingFlex||!g.index||g.drawRange.start||g.drawRange.count!==Infinity)return;
 const node=parser.json.nodes[link.nodes];
 if(!node?.name?.startsWith('R2 '))return;
 const fixed=fittings.has(node.name.slice(3).replace(/\.\d+$/,''));
 if(!full&&!fixed)return;
 const mesh=parser.json.meshes[node.mesh],p=mesh.primitives[0];
 if(mesh.primitives.length!==1||p.targets||p.indices==null||(p.mode??4)!==4||!g.attributes.normal)return;
 const index=await readField(parser,p.indices,g.index);
 if(!index||index.normalized||!(index.array instanceof Uint16Array||index.array instanceof Uint32Array))return;
 const fields={};
 for(const [semantic,id] of Object.entries(p.attributes)){
  const name=semantics[semantic];
  if(!name)return;
  const field=await readField(parser,id,g.attributes[name]);
  if(!field)return;
  fields[name]=field;
 }
 // The cockpit daylight bake is applied after GLB parsing.
 for(const name of ['meDaylight','meBent'])if(g.attributes[name])fields[name]=g.attributes[name];
 if(Object.keys(g.attributes).some(name=>!fields[name]))return;
 return {part,fields,indices:index.array,fixed};
}

export async function readMeDeck(asset,full=false){
 const {scene}=asset,parser=asset.parser??asset;
 const deck=scene.getObjectByName('R2_Flight_deck');
 if(!deck||parser?.json.asset.extras?.revision!==15)return;
 const animated=new Set(parser.json.animations?.flatMap(a=>a.channels.map(c=>c.target.node)));
 const rows=await Promise.all(deck.children.map(part=>{
  if(full&&animated.has(part.gltfNode??parser.associations?.get(part)?.nodes))return;
  return primitiveData(parser,part,full);
 }));
 return {deck,rows:rows.filter(Boolean)};
}

export function createDeckMesh(scene,{part,fields,indices}){
 const mesh=new Mesh(part.name,scene);
 try{
  mesh.isVisible=false;
  mesh.isPickable=false;
  mesh.alwaysSelectAsActiveMesh=true;
  mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
  mesh.useVertexColors=!!part.material.vertexColors;
  mesh.hasVertexAlpha=mesh.useVertexColors&&fields.color?.itemSize===4;
  const layout=[];
  let stride=0;
  for(const [name,a] of Object.entries(fields)){
   const size=name==='color'?4:a.itemSize;
   layout.push({name,a,size,offset:stride});
   stride+=size;
  }
  const count=fields.position.array.length/3,data=new Float32Array(count*stride);
  for(const {a,offset,size} of layout){
   const scale=a.normalized?1/(a.array instanceof Uint8Array?255:65535):1;
   for(let i=0;i<count;i++)for(let j=0;j<size;j++)
    data[i*stride+offset+j]=j<a.itemSize?a.array[i*a.itemSize+j]*scale:1;
  }
  const engine=scene.getEngine(),buffer=new Buffer(engine,data,false,stride);
  for(const {name,size,offset} of layout){
   const kind=name==='uv1'?'uv2':name;
   mesh.setVerticesBuffer(new VertexBuffer(engine,buffer,kind,{stride,size,offset,takeBufferOwnership:true}),true,count);
  }
  mesh.setIndices(indices,count);
  return mesh;
 }catch(error){mesh.dispose();throw error;}
}

export function createDeck(scene,{deck,rows}){
 const parts=new Map(),path=new Set();
 for(let node=deck;node;node=node.parent)path.add(node);
 let vertices=0,triangles=0;
 function dispose(){
  for(const {mesh} of parts.values())mesh.dispose();
  parts.clear();
  path.clear();
 }
 try{
  for(const row of rows){
   const mesh=createDeckMesh(scene,row);
   parts.set(row.part,{mesh,matrix:Matrix.Identity()});
   vertices+=mesh.getTotalVertices();
   triangles+=mesh.getTotalIndices()/3;
  }
 }catch(error){dispose();throw error;}
 // Preserve original sibling order. The loader's nodes remain available for
 // interaction and shadow metadata outside the Babylon render traversal.
 function traverse(root,visit,draw){
  for(const entry of parts.values())entry.mesh.isVisible=false;
  function walk(node){
   if(!node.visible)return;
   visit(node);
   for(const child of node.children){
    if(node===deck){
     const entry=parts.get(child);
     if(entry){
      if(child.visible)draw(child,entry);
      continue;
     }
    }
    if(path.has(child))walk(child);
    else child.traverseVisible(visit);
   }
  }
  walk(root);
 }
 return {parts,traverse,dispose,stats:{parts:parts.size,vertices,triangles}};
}
