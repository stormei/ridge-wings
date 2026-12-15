import test from 'node:test';
import assert from 'node:assert/strict';
import {createShowcaseMesh,sampleTerrarium} from '../src/showcase/showcase-mesh.js';

const raster=h=>{const a=new Uint8ClampedArray(256*256*4);for(let i=0;i<a.length;i+=4){const v=h+32768;a[i]=Math.floor(v/256);a[i+1]=v%256;a[i+3]=255;}return a;};
test('height sampling crosses raster borders and corners continuously',()=>{
 const tiles=new Map([['0/0',raster(100)],['1/0',raster(200)],['0/1',raster(300)],['1/1',raster(400)]]);
 assert.equal(sampleTerrarium(tiles,1,.5),150);
 assert.equal(sampleTerrarium(tiles,1,1),250);
 assert.ok(Math.abs(sampleTerrarium(tiles,1-1e-9,.5)-sampleTerrarium(tiles,1+1e-9,.5))<.001);
 assert.equal(sampleTerrarium(tiles,2,2),400,'outer border clamps to last available raster');
});
test('fine and coarse tiles share the same edge polyline including intermediate vertices',()=>{
 for(const [fine,coarse] of [[128,64],[64,32]]){
  const build=(segments,offset,edge)=>createShowcaseMesh({segments,edges:{north:segments,south:segments,west:edge,east:edge},point:(u,v)=>[offset+u,Math.sin(v*31)*700+Math.cos((offset+u)*9)*50,v*10000]});
  const a=build(fine,0,coarse),b=build(coarse,1,coarse),pa=a.attributes.position,pb=b.attributes.position;
  for(let j=0;j<=fine;j++){
   const k=j/2,lo=Math.floor(k),hi=Math.min(coarse,Math.ceil(k)),f=k-lo;
   for(const get of ['getX','getY','getZ']){
    const expected=pb[get](lo*(coarse+1))*(1-f)+pb[get](hi*(coarse+1))*f;
    assert.ok(Math.abs(pa[get](j*(fine+1)+fine)-expected)<.0001);
   }
  }
  assert.equal(pa.count,(fine+1)**2+fine*4);
  const firstBottom=(fine+1)**2;
  assert.ok(Math.abs(pa.getY(0)-pa.getY(firstBottom)-120)<.0001);
  assert.ok([...a.attributes.normal.array].every(Number.isFinite));a.dispose();b.dispose();
 }
});
