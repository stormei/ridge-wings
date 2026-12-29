import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {plantGeometry} from '../src/scenery/vegetation/species.js';

const directions=[];
for(const elevation of [0,30,60,90]){
  const angle=elevation*Math.PI/180;
  for(let a=0;a<360;a+=30){
    const yaw=a*Math.PI/180;
    directions.push(new Vector3(Math.cos(angle)*Math.sin(yaw),Math.sin(angle),Math.cos(angle)*Math.cos(yaw)));
    if(elevation===90)break;
  }
}

// A shoot has two or four triangles. Count the views in which less than 10%
// of their combined area is projected. This measures geometry before
// alpha testing and occlusion by neighbouring leaves.
function exposure(mesh){
  const {position,part}=mesh.attributes,index=mesh.index.array;
  const point=i=>Vector3.FromArray(position.array,index[i]*3);
  const normal=i=>Vector3.Cross(point(i+1).subtract(point(i)),point(i+2).subtract(point(i)));
  let area=0,thin=0;
  for(let i=0;i<index.length;i+=6){
    if(part.getX(index[i])!==1)continue;
    // A four-triangle shoot shares its centre pair with the second panel.
    const panels=[normal(i),normal(i+3)];
    if(index[i+1]===index[i]+4||index[i+2]===index[i]+4){
      panels.push(normal(i+6),normal(i+9));
      i+=6;
    }
    const total=panels.reduce((sum,n)=>sum+n.length(),0);
    assert.ok(total>0);
    area+=total;
    for(const view of directions){
      if(panels.reduce((sum,n)=>sum+Math.abs(view.dot(n)),0)<.1*total)thin++;
    }
  }
  return {area,thin};
}

test('folded leaf sections keep depth across viewing angles at the M54 triangle budget',()=>{
  for(const cinematic of [false,true])for(let kind=0;kind<7;kind++){
    let oldThin=0,newThin=0,oldArea=0,newArea=0;
    for(let variant=0;variant<3;variant++){
      const make=enabled=>plantGeometry(kind,0,variant,cinematic,!cinematic,true,true,true,enabled);
      const old=make(false),next=make(true);
      assert.equal(next.index.count,old.index.count);
      assert.deepEqual(next.attributes.part.array,old.attributes.part.array);
      assert.ok(next.attributes.uv.array.every(x=>x>=0 && x<=1));
      for(const attr of ['normal','position'])assert.ok(next.attributes[attr].array.every(Number.isFinite));
      const before=exposure(old),after=exposure(next);
      oldThin+=before.thin;newThin+=after.thin;oldArea+=before.area;newArea+=after.area;
      old.dispose();next.dispose();
    }
    assert.ok(newArea/oldArea>.93 && newArea/oldArea<1.02);
    assert.ok(newThin<oldThin*.6);
  }
});

test('M55 leaves distant meshes and earlier profiles intact',()=>{
  for(const [level,close] of [[0,false],[1,true]])for(let kind=0;kind<=5;kind++){
    const make=enabled=>plantGeometry(kind,level,1,true,false,true,true,close,enabled);
    const old=make(false),next=make(true);
    for(const name of Object.keys(old.attributes)){
      assert.deepEqual(next.attributes[name].array,old.attributes[name].array);
    }
    old.dispose();next.dispose();
  }
});
