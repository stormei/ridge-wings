import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {plantGeometry} from '../src/scenery/vegetation/species.js';

function crown(kind,level,variant){
  const mesh=plantGeometry(kind,level,variant);
  const {position,part}=mesh.attributes;
  let bottom=Infinity,top=0,skirt=0,apex=0,basalWood=0;
  for(let i=0;i<part.count;i++){
    const y=position.getY(i);
    if(part.getX(i)===0){
      if(y<.05)basalWood++;
      continue;
    }
    const radius=Math.hypot(position.getX(i),position.getZ(i));
    bottom=Math.min(bottom,y);
    top=Math.max(top,y);
    if(y<.4)skirt=Math.max(skirt,radius);
    if(y>=.8)apex=Math.max(apex,radius);
  }
  assert.ok(bottom>0&&top>=.99&&top<1.025);
  assert.ok(mesh.index.count/3<=(level?92:[1056,692,828,768,860][kind]));
  mesh.dispose();
  return {bottom,skirt,apex,basalWood};
}

test('near and middle silhouettes distinguish spruce skirts, clear pine trunks and broadleaf forks',()=>{
  // A single middle mesh is shared across rotations of each species.
  for(const [level,variant] of [[0,0],[0,1],[0,2],[1,0]]){
    const [spruce,pine,birch,mountain,broadleaf]=[0,1,2,3,4].map(k=>crown(k,level,variant));
    assert.ok(spruce.bottom<.1&&spruce.skirt>2*spruce.apex);
    assert.ok(pine.bottom>.4&&pine.apex>.35);
    for(const leafy of [birch,mountain,broadleaf]){
      assert.ok(leafy.bottom<.3&&leafy.apex>.3&&leafy.skirt>.25);
    }
    if(level===0)assert.ok(mountain.basalWood>birch.basalWood);
  }
});

test('the shortest ground cover uses tapered blades and lightweight heather',()=>{
  for(let variant=0;variant<3;variant++){
    const grass=plantGeometry(7,0,variant),heather=plantGeometry(6,0,variant);
    assert.ok(grass.index.count/3<=15);
    assert.ok(heather.index.count/3<=104);
    const p=grass.attributes.position;
    for(let i=0;i<p.count;i+=3){
      assert.ok(p.getY(i)<0&&p.getY(i+1)<0&&p.getY(i+2)>0);
      assert.ok(Math.hypot(p.getX(i)-p.getX(i+1),p.getZ(i)-p.getZ(i+1))>.03);
    }
    grass.dispose();heather.dispose();
  }
});

test('both side projections retain low spruce boughs and high pine crowns',()=>{
  const atlas=inflateSync(readFileSync(new URL('../public/vegetation/crowns.bin',import.meta.url)));
  function area(kind,row,start,end){
    let pixels=0;
    for(let y=start;y<end;y++)for(let x=0;x<96;x++){
      if(atlas[((row*96+y)*768+kind*96+x)*4+3])pixels++;
    }
    return pixels;
  }
  for(const row of [0,4]){
    const low=kind=>area(kind,row,9,40),high=kind=>area(kind,row,56,87);
    assert.ok(low(0)>2*high(0));
    assert.ok(high(1)>4*low(1));
    for(const kind of [2,3,4])assert.ok(low(kind)>2*low(1)&&high(kind)>high(0));
  }
});
