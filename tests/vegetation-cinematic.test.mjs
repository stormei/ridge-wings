import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {normalizeVegetation} from '../src/scenery/vegetation/vegetation-studio-data.js';

test('Cinematic bends close sprays without changing roots, tips or the baked atlas input',()=>{
  for(let kind=0;kind<5;kind++)for(let variant=0;variant<3;variant++){
    const standard=plantGeometry(kind,0,variant),tree=plantGeometry(kind,0,variant,true);
    const {position,part,uv}=tree.attributes;
    const plain=standard.attributes.position;
    let original=0,bends=0;
    for(let i=0;i<part.count;i++){
      if(part.getX(i)===1&&uv.getY(i)===.5){
        const delta=position.getY(i)-.5*(position.getY(i-4)+position.getY(i-2));
        assert.ok(kind===0 ? delta<0 : delta>0);
        assert.ok(position.getY(i)>0&&position.getY(i)<=1);
        bends++;
      }else{
        assert.equal(position.getX(i),plain.getX(original));
        assert.equal(position.getY(i),plain.getY(original));
        assert.equal(position.getZ(i),plain.getZ(original++));
      }
    }
    assert.ok(bends>100);
    assert.equal(original,plain.count);
    assert.ok(tree.index.count<=standard.index.count*1.22);
    tree.dispose();standard.dispose();
  }
});

test('mid-range crown clusters have closed undersides, outward faces and distinct skirt heights',()=>{
  for(let kind=0;kind<5;kind++){
    const tree=plantGeometry(kind,1,0,true);
    const {part,position,normal}=tree.attributes;
    const edges=new Map();
    let base=1,tip=0;
    for(let i=0;i<tree.index.count;i+=3){
      const ids=tree.index.array.subarray(i,i+3);
      if(!part.getX(ids[0]))continue;
      const [a,b,c]=Array.from(ids,id=>Vector3.FromArray(position.array,id*3));
      base=Math.min(base,a.y,b.y,c.y);
      tip=Math.max(tip,a.y,b.y,c.y);
      const n=new Vector3();
      for(let j=0;j<3;j++){
        n.addInPlace(Vector3.FromArray(normal.array,ids[j]*3));
        const edge=[ids[j],ids[(j+1)%3]].sort((a,b)=>a-b).join(',');
        edges.set(edge,(edges.get(edge)??0)+1);
      }
      assert.ok(Vector3.Cross(b.subtract(a),c.subtract(a)).dot(n)>0);
    }
    assert.ok([...edges.values()].every(n=>n===2));
    assert.ok(base>0&&(kind===0 ? base<.10 : kind===1 ? base>.4 : base<.30));
    assert.equal(tip,1);
    assert.ok(tree.index.count/3<=92);
    tree.dispose();
  }
});

test('Cinematic lifts the local atlas centre and leaves regional geometry, batches and stem data intact',()=>{
  function sample(cinematicTrees){
    const scene=new FlightWorld(0,0),camera=new PilotCamera(60,1,.1,20000);
    const studioData=normalizeVegetation({areas:[-1000,-4000].map(z=>({x:0,z,radius:20,density:190}))});
    const layer=createVegetation({scene,camera,cinematicTrees,studioOnly:true,studioData,
      location:{lat:48,lon:0,elevationM:0},sampleHeight:()=>0,worldCover:()=>10});
    for(let i=0;layer.stats.pending&&i<20;i++)layer.update();
    assert.equal(layer.stats.pending,false);
    const pages=layer.root.children.filter(m=>m.visible).map(m=>{
      const {attributes:{baseHeight,position,uv},instanceCount,index}=m.geometry;
      const {array,stride}=baseHeight.data;
      return {name:m.name,rows:array.slice(0,instanceCount*stride),position,uv,triangles:index.count/3};
    });
    layer.dispose();
    return pages;
  }
  const standard=sample(false),cinematic=sample(true);
  const rows=({name,rows})=>({name,rows});
  assert.deepEqual(standard.map(rows),cinematic.map(rows));
  const local=cinematic.find(p=>p.name==='Forest LOD 2');
  assert.equal(local.triangles,4);
  assert.equal(local.position.count,5);
  assert.equal(local.position.getZ(4),1);
  assert.deepEqual([local.uv.getX(4),local.uv.getY(4)],[.5,.5]);
  assert.ok(cinematic.some(p=>p.name==='Forest LOD 3'));
  assert.ok(cinematic.filter(p=>p!==local).every(p=>p.triangles===2));
  assert.ok(standard.every(p=>p.triangles===2));
});
