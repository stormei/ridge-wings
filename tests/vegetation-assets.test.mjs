import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {SPECIES} from '../src/scenery/vegetation/habitat.js';
import {plantGeometry,sprayMask} from '../src/scenery/vegetation/species.js';

for(const [i,name] of SPECIES.entries())test(name+' has distinct, deterministic, UV mapped three-dimensional variants',()=>{
  const g=plantGeometry(i),a=plantGeometry(i,0,1),b=plantGeometry(i,0,2);
  assert.notDeepEqual(g.attributes.position.array,a.attributes.position.array);
  assert.notDeepEqual(a.attributes.position.array,b.attributes.position.array);
  assert.deepEqual(b.attributes.position.array,plantGeometry(i,0,2).attributes.position.array);
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
  assert.ok(g.attributes.uv.array.every(x=>x>=0&&x<=1));
  assert.ok(g.index.array.every(index=>index<g.attributes.position.count));
  assert.ok(g.boundingBox.min.y<0&&g.boundingBox.max.y>.75);
  assert.ok(g.boundingBox.max.x-g.boundingBox.min.x>.36&&g.boundingBox.max.z-g.boundingBox.min.z>.36);
  if(i<6){
    assert.ok(g.index.count/3>=500&&g.index.count/3<=2000);
    const simplified=plantGeometry(i,1);
    assert.ok(simplified.index.count/3<=100&&simplified.index.count/3>=30);
    assert.ok(simplified.index.array.every(index=>index<simplified.attributes.position.count));
  }
});

test('all 64 baked frames have clear borders, a silhouette and finite normal/coverage data',()=>{
  const read=name=>inflateSync(readFileSync(new URL('../public/vegetation/'+name+'.bin',import.meta.url)));
  assert.deepEqual(read('sprays'),Buffer.from(sprayMask()));
  const image=read('crowns');
  assert.equal(image.length,768**2*4);
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    let covered=0;
    for(let x=0;x<96;x++)for(let y=0;y<96;y++){
      const k=((j*96+y)*768+i*96+x)*4;
      if(x===0||x===95||y===0||y===95)assert.equal(image[k+3],0);
      if(image[k+3]){assert.ok(image[k+2]>0);covered++;}
    }
    assert.ok(covered>30&&covered<8200);
  }
});
