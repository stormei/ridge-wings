import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {botanicalOutline} from '../src/rendering/babylon/bjorli-forest.js';
import {crownTile as N} from '../src/scenery/vegetation/crown-atlas.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const fract=v=>v-Math.floor(v);
function smooth(a,b,x){
 const t=clamp((x-a)/(b-a),0,1);
 return t*t*(3-2*t);
}
// CPU mirror of the tile remap before border clamping. Bounds are checked
// at all corners of the control box, including unlikely simultaneous bends.
function shape(u,v,[a,b,c,d],broad=true,pixels=18){
 const x=clamp((u-.5)/.41,-1,1),y=clamp((v-.5)/.41,-1,1);
 const w=1-x*x;
 const lean=smooth(-.76,.99,y)*a*(broad?.093:.068);
 const taper=w*x*b*(.045+.125*y);
 const strength=w*smooth(2,11,pixels);
 return [u+(lean+taper)*strength,v+(.058*c+.132*x*d)*(1-y*y)*strength];
}

test('distant growth warp remains upright with anchored roots and no change below two pixels',()=>{
 assert.doesNotMatch(botanicalOutline,/textureSample|sin\(|cos\(|input\.shade|uniforms\./);
 assert.ok(botanicalOutline.includes('smoothstep(2.,11.,input.stand.w)'));
 for(let corner=0;corner<16;corner++){
  const keys=[1,2,4,8].map(bit=>corner&bit?1:-1);
  for(const broad of [false,true]){
   assert.deepEqual(shape(.5,.09,keys,broad),[.5,.09]);
   for(let i=0;i<40;i++)for(let j=0;j<40;j++){
    const u=.09+i*.0205,v=.09+j*.0205,h=.0001;
    assert.deepEqual(shape(u,v,keys,broad,2),[u,v]);
    const [x,y]=shape(u,v,keys,broad);
    const [xx,yx]=shape(u+h,v,keys,broad);
    const [xy,yy]=shape(u,v+h,keys,broad);
    assert.ok((xx-x)*(yy-y)-(xy-x)*(yx-y)>0,'folded atlas region');
   }
  }
 }
});

// The projection stays at native mask resolution so we can isolate the
// influence of the height control from aspect, mips, wind and camera jitter.
for(const pixels of [9,18])test('same-form neighbours retain projected area with distinct outlines at height control '+pixels,t=>{
 const atlas=inflateSync(readFileSync('public/vegetation/botanical-crowns.bin'));
 for(let kind=0;kind<5;kind++){
  let before=0,after=0,xor=0,union=0;
  for(let form=0;form<4;form++){
   const previous=new Uint8Array(N*N);
   for(let k=0;k<12;k++){
    const seed=(form+(k+.5)/12)*.25;
    const keys=[31.47,53.83,83.39,17.23].map(n=>2*fract(seed*n)-1);
    const covered=(u,v)=>{
     const x=Math.floor(clamp(u,.084,.916)*N),y=Math.floor(clamp(v,.084,.916)*N);
     return atlas[4*((4*form*N+y)*8*N+kind*N+x)+3]>=55?1:0;
    };
    for(let i=0;i<N*N;i++){
     const u=(i%N+.5)/N,v=(Math.floor(i/N)+.5)/N;
     const hit=covered(...shape(u,v,keys,kind>=2,pixels));
     before+=covered(u,v);
     after+=hit;
     if(k){xor+=hit^previous[i];union+=hit|previous[i];}
     previous[i]=hit;
    }
   }
  }
  t.diagnostic(JSON.stringify({kind,area:after/before,difference:xor/union}));
  assert.ok(Math.abs(after/before-1)<.03);
  assert.ok(xor/union>.2);
 }
});
