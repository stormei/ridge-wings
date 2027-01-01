// Offline-only master extraction. Source models remain in ignored storage.
// node scripts/botanical-source.mjs --download    # cache verified inputs
// node scripts/botanical-source.mjs               # reproduce from local files
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,openSync,closeSync,readSync,readFileSync,writeFileSync,createReadStream} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const root='tmp/botanical';
const sources=[
 ['fir_tree_01','0a184431efdba9e4bf76900d8d56504d','26d2bf6d4d2e32d3524e8fa3760f643f'],
 ['pine_tree_01','9bc0153071011411957a74e473d24858','3079e56cc48c57d8ba530d005e86bae6'],
 ['tree_small_02','63f42b19687332f7b3a5c8b531734d8e','7a7019a87e6fe0d7475c0fa2e08d8962']
].map(([id,g,b])=>({
 id,url:'https://polyhaven.com/a/'+id,license:'CC0-1.0',
 authors:id==='tree_small_02'?['Rico Cilliers']:['Rob Tuytel','Rico Cilliers'],
 files:[['1k',id+'_1k.gltf',g],['8k',id+'.bin',b]].map(([tier,name,md5])=>({
  name,md5,url:'https://dl.polyhaven.org/file/ph-assets/Models/gltf/'+tier+'/'+id+'/'+name
 }))
}));
async function verify({name,url,md5}){
 const file=join(root,name);
 if(!existsSync(file)&&process.argv.includes('--download')){
  execFileSync('curl',['--fail','--silent','--show-error','--location','--retry','2',url,'-o',file]);
 }
 const hash=createHash('md5');
 for await(const chunk of createReadStream(file))hash.update(chunk);
 assert.equal(hash.digest('hex'),md5,'Unexpected Poly Haven data for '+name);
}

// Pinned glTF inputs are Y-up, tightly packed and indexed. Ignore the
// presentation translations that space the A/B/C models side by side.
function stream(g,fd,index){
 const a=g.accessors[index],view=g.bufferViews[a.bufferView];
 assert.ok(!a.sparse&&!view.byteStride&&!a.byteOffset&&view.buffer===0);
 const Type=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];
 const array=new Type(a.count*({SCALAR:1,VEC3:3})[a.type]);
 assert.equal(array.byteLength,view.byteLength);
 assert.equal(readSync(fd,array,0,array.byteLength,view.byteOffset??0),array.byteLength);
 return array;
}

function sample(g,fd,node){
 assert.ok(!node.matrix&&!node.rotation&&!node.scale);
 const mesh=g.meshes[node.mesh];
 const part=re=>mesh.primitives.find(p=>re.test(g.materials[p.material].name));
 const leaves=part(/twig|leaves/),trunk=part(/trunk/);
 const pos=stream(g,fd,leaves.attributes.POSITION),idx=stream(g,fd,leaves.indices);
 const wood=stream(g,fd,trunk.attributes.POSITION);
 const {min,max}=g.accessors[leaves.attributes.POSITION];
 const height=max[1],width=2*Math.max(-min[0],-min[2],max[0],max[2]);
 const round=v=>Math.round(v*100000)/100000;
 const point=(x,y,z)=>[round(x/width),round(y/height),round(z/width)];
 // The model origin is at the foot. Approximate the central conductor
 // with horizontal sections of the authored trunk, excluding side boughs.
 const stem=[[0,0,0]],top=g.accessors[trunk.attributes.POSITION].max[1];
 for(let j=1;j<=24;j++){
  let x=0,z=0,n=0;
  const y=top*j/24;
  for(let i=0;i<wood.length;i+=3)if(Math.abs(wood[i+1]-y)<top/48){
   x+=wood[i];z+=wood[i+2];n++;
  }
  if(n)stem.push(point(x/n,y,z/n));
 }
 stem.push([stem.at(-1)[0],1,stem.at(-1)[2]]);
 // Stratified inverse CDF sampling of *surface area*, independent of
 // tessellation density. No random growth or new branch layout.
 const cdf=new Float64Array(idx.length/3);
 let total=0;
 for(let i=0;i<idx.length;i+=3){
  const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
  const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2];
  const u=pos[c]-pos[a],v=pos[c+1]-pos[a+1],w=pos[c+2]-pos[a+2];
  total+=Math.sqrt((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2);
  cdf[i/3]=total;
 }
 assert.ok(total>0&&Number.isFinite(total));
 const points=[],count=12288;
 let t=0,state=3171;
 function uniform(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
 for(let j=0;j<count;j++){
  const target=(j+uniform())*total/count;
  while(cdf[t]<=target)t++;
  const a=3*idx[t*3],b=3*idx[t*3+1],c=3*idx[t*3+2];
  const u=Math.sqrt(uniform()),v=u*uniform();
  const at=i=>pos[a+i]*(1-u)+pos[b+i]*(u-v)+pos[c+i]*v;
  points.push(point(at(0),at(1),at(2)));
 }
 for(const [x,y,z] of [...points,...stem])assert.ok(Math.abs(x)<=.5&&Math.abs(z)<=.5&&y>=0&&y<=1);
 console.log(node.name,'height',round(height),'width',round(width),'triangles',cdf.length);
 return {points,stem};
}

mkdirSync(root,{recursive:true});
const result=[];
for(const source of sources){
 for(const f of source.files)await verify(f);
 const g=JSON.parse(readFileSync(join(root,source.files[0].name),'utf8'));
 assert.equal(g.buffers[0].uri,source.files[1].name);
 const fd=openSync(join(root,source.files[1].name),'r');
 try{
  const [primary,...variants]=g.nodes.map(node=>sample(g,fd,node));
  result.push({...primary,variants});
 }finally{closeSync(fd);}
}
writeFileSync(join(root,'sources.json'),JSON.stringify(sources,null,2)+'\n');
writeFileSync(join(root,'masters.json'),JSON.stringify(result)+'\n');
