import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {plantGeometry,sprayMask} from '../src/scenery/vegetation/species.js';

const unpack=name=>inflateSync(readFileSync(new URL('../public/vegetation/'+name+'.bin',import.meta.url)));
test('both spray bakes are reproducible and the new silhouettes keep holes between twigs',()=>{
 const old=unpack('sprays'),fresh=unpack('sprays-m54');
 assert.deepEqual(old,Buffer.from(sprayMask()));
 assert.deepEqual(fresh,Buffer.from(sprayMask(true)));
 assert.equal(fresh.length,256*256*2);
 for(const channel of [0,1]){
  // Approximate the WebGPU alpha test after averaging a mip footprint.
  for(const n of [1,4,16]){
   function coverage(data){
    let hits=0;
    for(let y=0;y<256;y+=n)for(let x=0;x<256;x+=n){
     let sum=0;
     for(let i=0;i<n;i++)for(let j=0;j<n;j++)sum+=data[2*((y+i)*256+x+j)+channel];
     if(sum/(255*n*n)>.205)hits++;
    }
    return hits;
   }
   const before=coverage(old),after=coverage(fresh);
   // Fine leaves should leave open sky across roughly two thirds of
   // the card. Coarse mips should retain most of the M53 envelope.
   assert.ok(after<before);
   if(n===1)assert.ok(after>.30*256**2&&after<.40*256**2);
   if(n===16)assert.ok(after>.74*before);
  }
 }
});
test('M54 uses the same near triangle budget and retains the middle silhouettes',()=>{
 for(const cinematic of [false,true])for(let kind=0;kind<=6;kind++)for(let variant=0;variant<3;variant++){
  for(const level of [0,1]){
   if(level===1&&kind===6)continue;
   const mesh=enabled=>plantGeometry(kind,level,variant,cinematic,!cinematic,true,true,enabled);
   const base=mesh(false),next=mesh(true);
   assert.equal(next.index.count,base.index.count);
   assert.ok(next.attributes.position.count<=base.attributes.position.count);
   const {position,normal,part}=next.attributes;
   assert.ok(position.array.every(Number.isFinite));
   assert.ok(normal.array.every(Number.isFinite));
   assert.ok(next.index.array.every(i=>i<position.count));
   assert.equal(part.count,position.count);
   if(level===0){
    assert.notDeepEqual(position.array,base.attributes.position.array);
    assert.ok(next.boundingBox.min.y<=0&&next.boundingBox.max.y<=1.1);
   }else assert.deepEqual(position.array,base.attributes.position.array);
   next.dispose();base.dispose();
  }
 }
});

test('slope plants spread rooted shoots across the existing footprint',()=>{
 for(const kind of [5,6])for(let variant=0;variant<3;variant++){
  const mesh=plantGeometry(kind,0,variant,true,false,true,true,true);
  const {position,uv,part}=mesh.attributes;
  const roots=new Set();
  for(let i=0;i<position.count;i++){
   if(part.getX(i)!==1||uv.getY(i)!==0||uv.getX(i)!==0)continue;
   const x=(position.getX(i)+position.getX(i+1))*.5;
   const z=(position.getZ(i)+position.getZ(i+1))*.5;
   const y=(position.getY(i)+position.getY(i+1))*.5;
   if(y>=0)continue;
   assert.ok(Math.hypot(x,z)>.13&&Math.hypot(x,z)<.30);
   roots.add([x.toFixed(2),z.toFixed(2)].join(','));
  }
  assert.equal(roots.size,kind===5?4:8);
  assert.equal(mesh.index.count/3,kind===5?98:24);
  mesh.dispose();
 }
});
