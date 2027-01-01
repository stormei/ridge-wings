import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';

const tree=decodeBotanical(inflateSync(readFileSync('public/vegetation/botanical-models.bin')));

// Recover each connected shoot from the packed indices, independently
// of vertex order. Roots must coincide exactly after float32 packing.
for(const [kind,species] of ['spruce','Scots pine'].entries()){
 test(species+' secondary sprays have one folded, textured shoot per primary shoulder',t=>{
  let count=0;
  for(let form=0;form<4;form++){
   const {attributes:{position,uv,part},index,name}=tree(kind,1,form);
   const point=i=>Vector3.FromArray(position.array,3*i);
   for(const [tag,station] of [[3,.58],[3.046875,.62]]){
    const shoulders=new Set(),edges=new Map();
    for(let i=0;i<position.count;i++){
     if(part.getX(i)===2&&uv.getY(i)===Math.fround(station))shoulders.add(i);
     if(part.getX(i)===tag)edges.set(i,[]);
    }
    assert.ok(shoulders.size>0,name);
    for(let i=0;i<index.count;i+=3){
     const [a,b,c]=index.array.subarray(i,i+3);
     if(!edges.has(a))continue;
     edges.get(a).push(b,c);
     edges.get(b).push(c,a);
     edges.get(c).push(a,b);
     const du=j=>uv.getX(j)-uv.getX(a),dv=j=>uv.getY(j)-uv.getY(a);
     assert.ok(Math.abs(du(b)*dv(c)-du(c)*dv(b))>1e-5,name+' collapsed UV');
    }
    while(edges.size){
     const shoot=new Set([edges.keys().next().value]);
     for(const i of shoot){
      for(const j of edges.get(i))shoot.add(j);
      edges.delete(i);
     }
     const centreAt=y=>[...shoot].filter(i=>uv.getX(i)===.5&&uv.getY(i)===y);
     const roots=centreAt(0),tips=centreAt(1);
     assert.equal(roots.length,1,name);
     assert.equal(tips.length,1,name);
     const root=point(roots[0]),axis=point(tips[0]).subtract(root);
     const shoulder=[...shoulders].find(i=>point(i).equals(root));
     assert.ok(shoulders.delete(shoulder),name+' detached or duplicate root');
     const offsets=[...shoot].map(i=>point(i).subtract(root));
     assert.ok(offsets.some(a=>offsets.some(b=>
      Math.abs(Vector3.Dot(axis,Vector3.Cross(a,b)))>1e-9)),name+' flat shoot');
     count++;
    }
    assert.equal(shoulders.size,0,name+' missing lateral shoot');
   }
  }
  t.diagnostic(count+' attached shoots across four forms');
 });
}
