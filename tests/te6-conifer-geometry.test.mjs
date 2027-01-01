import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';

const tree=decodeBotanical(inflateSync(readFileSync(
 new URL('../public/vegetation/botanical-models.bin',import.meta.url))));
const vector=(attr,i)=>Vector3.FromArray(attr.array,i*3);

// The packed middle trunk has three segments, each with a pair of
// triangular rings. Recover the centreline from the actual wood vertices.
function stemAt(p,y){
 const i=6*Math.min(2,Math.max(0,Math.floor(y*3)));
 const centre=j=>vector(p,j).add(vector(p,j+2)).add(vector(p,j+4)).scale(1/3);
 const a=centre(i),b=centre(i+1);
 return Vector3.Lerp(a,b,(y-a.y)/(b.y-a.y));
}

for(const [kind,species] of ['spruce','Scots pine'].entries()){
 test(species+' middle branches join the stem, enclose volume and carry distinct lighting normals',()=>{
  for(let form=0;form<4;form++){
   const mesh=tree(kind,1,form),indices=mesh.index.array;
   const {position:p,normal,part,uv}=mesh.attributes;
   const branches=new Map(),sprays=[];
   for(let i=0;i<p.count;i++){
    if(!part.getX(i))continue;
    if(part.getX(i)>=3){
     if(uv.getY(i)===0)sprays.push([]);
     sprays.at(-1).push(i);
     continue;
    }
    const id=Math.round(uv.getX(i));
    assert.ok([0,.25].includes(Math.abs(id-uv.getX(i))));
    if(!branches.has(id))branches.set(id,[]);
    branches.get(id).push(i);
   }
   assert.ok(branches.size>=10);
   assert.equal(sprays.length,2*branches.size);
   assert.ok(indices.length<=(kind===0?226:194)*3,'middle conifer triangle budget');
   for(const [id,vertices] of branches){
    const label=species+' '+form+' branch '+id;
    const sorted=vertices.toSorted((a,b)=>uv.getY(a)-uv.getY(b));
    const first=sorted[0],last=sorted.at(-1);
    assert.equal(uv.getY(first),0,label);
    assert.equal(uv.getY(last),1,label);
    const root=vector(p,first),tip=vector(p,last);
    assert.ok(Vector3.Distance(root,stemAt(p,root.y))<.002,label);
    assert.ok(Vector3.Distance(root,tip)>.04,label);
    // Work in the branch chart. The ridge splits into inner and
    // outer stations with two separate wings at the widest point.
    const flare=sorted.slice(1,-1);
    assert.equal(flare.length,4,label);
    assert.deepEqual(flare.map(i=>uv.getX(i)-id),[0,-.25,.25,0],label);
    const [crest,left,right,leader]=flare.map(i=>vector(p,i));
    assert.ok(Vector3.Distance(crest,leader)>.02,label);
    const side=Vector3.Cross(tip.subtract(root),Vector3.Up()).normalize();
    const width=v=>Vector3.Dot(v.subtract(crest),side);
    assert.ok(width(left)*width(right)<0,label);
    assert.ok(flare.some(v=>flare.some(w=>Vector3.Dot(vector(normal,v),vector(normal,w))<.5)),label);
   }
   for(const [id,vertices] of [...branches.values(),...sprays].entries()){
    const label=species+' '+form+' branch or spray '+id;
    const root=vector(p,vertices[0]);
    if(part.getX(vertices[0])>=3)assert.equal(vertices.length,4,label);

    // Each directed edge must have exactly one reverse in the same
    // branch. Accumulate signed tetrahedron volumes about its root.
    const edges=new Set();
    const edgeKey=(i,j)=>i*p.count+j;
    let volume=0;
    for(let i=0;i<indices.length;i+=3){
     const a=indices[i],b=indices[i+1],c=indices[i+2];
     if(!vertices.includes(a))continue;
     assert.ok(vertices.includes(b)&&vertices.includes(c),label);
     for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const key=edgeKey(u,v);
      assert.ok(!edges.has(key),label);
      edges.add(key);
     }
     const u=i=>uv.getX(i)-uv.getX(a),v=i=>uv.getY(i)-uv.getY(a);
     assert.ok(Math.abs(u(b)*v(c)-v(b)*u(c))>1e-5,label+' collapsed texture chart');
     const x=vector(p,a),y=vector(p,b),z=vector(p,c);
     const face=Vector3.Cross(y.subtract(x),z.subtract(x));
     assert.ok(face.lengthSquared()>1e-14,label);
     // Stored normals are in physical crown widths. Scale the
     // horizontal components of the face normal to undo height stretch.
     const physical=face.multiplyByFloats(1,kind===0?.4:.48,1);
     const smooth=vector(normal,a).add(vector(normal,b)).add(vector(normal,c));
     assert.ok(Vector3.Dot(physical,smooth)>0,label+' inverted lighting');
     volume+=Vector3.Dot(x.subtract(root),face)/6;
    }
    for(const edge of edges){
     const u=Math.floor(edge/p.count),v=edge%p.count;
     assert.ok(edges.has(edgeKey(v,u)),label);
    }
    assert.ok(volume>1e-7,label);
   }
  }
 });
}
