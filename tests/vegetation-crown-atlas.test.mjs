import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {crownBase,crownTile,crownSize,crownCutoff} from '../src/scenery/vegetation/crown-atlas.js';
import {loadPlantMaps} from '../src/scenery/vegetation/foliage.js';
import {random} from '../src/scenery/vegetation/habitat.js';
import {bakeBranches,shadeCrown} from '../scripts/cinematic-foliage.mjs';

const read=name=>readFileSync(new URL('../public/vegetation/'+name+'.bin',import.meta.url));
const atlas=inflateSync(read('cinematic-crowns'));

test('Cinematic loads six growth forms with independent bark, retaining the standard option',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(read(url.slice('/vegetation/'.length,-4))));
  const standard=await loadPlantMaps(),enhanced=await loadPlantMaps(undefined,true);
  t.after(()=>[...standard,...enhanced].forEach(map=>map.dispose()));
  assert.deepEqual(standard.map(m=>m.image.width),[768,256]);
  assert.deepEqual(enhanced.map(m=>m.image.width),[2*crownSize,256,128,crownSize]);
  const depth=enhanced[3].image;
  assert.equal(depth.height,crownSize/2);
  assert.equal(depth.data[0],128);
  assert.ok(depth.data.some(value=>value<100)&&depth.data.some(value=>value>160));
  assert.deepEqual(enhanced[1].image.data,standard[1].image.data);
  assert.deepEqual(enhanced[2].image.data,bakeBranches());
  assert.ok(enhanced.every(m=>m.generateMipmaps));
  assert.equal(enhanced[2].wrapU,Texture.WRAP_ADDRESSMODE);
  assert.equal(enhanced[2].wrapV,Texture.WRAP_ADDRESSMODE);
  assert.equal(crownBase.length,6);
});

test('all 288 projected crowns have padded borders and distinct silhouettes',()=>{
  const N=crownTile,W=2*crownSize;
  const shapes=new Set();
  for(let v=0;v<12;v++)for(let u=0;u<24;u++){
    let count=0;
    const mask=Buffer.alloc(N*N);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const k=4*((v*N+y)*W+u*N+x);
      if(!atlas[k+3])continue;
      assert.ok(atlas[k+2]>0&&atlas[k+3]===255);
      assert.ok(x>0&&x<N-1&&y>0&&y<N-1);
      mask[y*N+x]=1;
      count++;
    }
    assert.ok(count>500&&count<8000);
    shapes.add(mask.toString('base64'));
  }
  assert.equal(shapes.size,288);
});

test('neighbouring shoots darken a recessed twig without changing normals or coverage',()=>{
  const n=16,p=8*n+8,depth=new Float32Array(n*n).fill(-10);
  depth[p]=0;depth[p+2]=.3;depth[p+7]=.5;
  const data=new Uint8Array(n*n*4).fill(255);
  shadeCrown(data,n,0,n,depth);
  assert.ok(data[p*4+2]<255);
  assert.equal(data[(p+7)*4+2],255);
  assert.deepEqual([...data.slice(p*4,p*4+2)],[255,255]);
  assert.equal(data[p*4+3],255);
});

test('bilinear filtering and view blending preserve approximate coverage through mip four',()=>{
  let alpha=Float32Array.from(atlas.filter((v,i)=>i%4===3),x=>x/255);
  const original=alpha.reduce((a,b)=>a+b,0)/alpha.length;
  for(let mip=0,w=2*crownSize;mip<=4;mip++,w/=2){
    const n=w/24;
    let covered=0;
    const samples=30000;
    for(let i=0;i<samples;i++){
      const frame=i%36;
      const u0=random(i,0),v0=random(i,1);
      const lo=.084;
      const x=(frame%12+12*(i%2)+Math.max(lo,Math.min(1-lo,u0)))*n-.5;
      const y=(Math.floor(frame/12)*4+Math.floor(i/36)%3+Math.max(lo,Math.min(1-lo,v0)))*n-.5;
      const u=x-Math.floor(x),v=y-Math.floor(y),k=Math.floor(x)+w*Math.floor(y);
      const bilinear=j=>(1-v)*((1-u)*(alpha[j]??0)+u*(alpha[j+1]??0))+
        v*((1-u)*(alpha[j+w]??0)+u*(alpha[j+w+1]??0));
      const t=random(i,2);
      if((1-t)*bilinear(k)+t*bilinear(k+n*w)>=crownCutoff)covered++;
    }
    assert.ok(Math.abs(covered/samples-original)<.06*original,'mip '+mip+' coverage '+covered/samples);
    const next=new Float32Array(alpha.length/4);
    for(let i=0;i<next.length;i++){
      const k=Math.floor(i/(w/2))*w*2+i%(w/2)*2;
      next[i]=(alpha[k]+alpha[k+1]+alpha[k+w]+alpha[k+w+1])/4;
    }
    alpha=next;
  }
});
