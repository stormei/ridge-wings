import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {shootBounds} from '../scripts/botanical-mesh.mjs';

function mipChain(data,n){
 const levels=[data];
 for(let size=n;size>1;size/=2){
  const next=new Uint8Array(size*size/4);
  for(let y=0;y<size;y+=2)for(let x=0;x<size;x+=2){
   const i=y*size+x;
   next[(y*size/2+x)/2]=Math.round((data[i]+data[i+1]+data[i+size]+data[i+size+1])/4);
  }
  data=next;
  levels.push(next);
 }
 return levels;
}
function sample(field,u,v){
 const n=Math.sqrt(field.length);
 const x=Math.max(0,Math.min(u*n-.5,n-1)),y=Math.max(0,Math.min(v*n-.5,n-1));
 const i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j;
 const k=j*n+i,a=i<n-1?1:0,b=j<n-1?n:0;
 return ((1-s)*field[k]+s*field[k+a])*(1-t)+((1-s)*field[k+b]+s*field[k+b+a])*t;
}

function verify(frame,levels){
 const [[left,bottomL],,[right,bottomR],[,topL],,[,topR]]=shootBounds[frame];
 const area=(.5-left)*(1+topL-bottomL)/2+(right-.5)*(1+topR-bottomR)/2;
 assert.ok(area<[.64,.97,.87][frame]);
 const limit=255*(frame===2?.195:.125);
 for(let mip=0;mip<=6;mip++){
  let discardedMax=0;
  for(let i=0;i<=1024;i++){
   const u=i/1024,leftSide=u<.5;
   const weight=leftSide?(.5-u)/(.5-left):(u-.5)/(right-.5);
   const start=weight*(leftSide?bottomL:bottomR);
   const end=1-weight*(1-(leftSide?topL:topR));
   for(let j=0;j<=1024;j++){
    const v=j/1024;
    if(u>=left&&u<=right&&v>=start&&v<=end)continue;
    const alpha=frame===2?sample(levels[mip],u,v):frame===0?
     sample(levels[mip],.81+.36*(u-.5),.395-.39*v):
     sample(levels[mip],.82-.32*(u-.5),.798-.346*v);
    discardedMax=Math.max(discardedMax,alpha);
   }
  }
  assert.ok(discardedMax<limit,JSON.stringify({frame,mip,discardedMax,limit}));
 }
}

test('the broadleaf trim excludes transparent texels through mip 6',()=>{
 const leaf=inflateSync(readFileSync('public/vegetation/enlb-leaves.bin'));
 verify(2,mipChain(leaf.filter((_,i)=>i%4===1),256));
});

test('both fir frames keep all resolved alpha at each flight mip',t=>{
 let fir;
 try{
  fir=execFileSync('ffmpeg',['-v','error','-i','public/textures/m79/fir-relief.jpg','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:14e6});
 }catch(error){
  if(error.code==='ENOENT')return t.skip('Offline fir mask validation requires FFmpeg');
  throw error;
 }
 assert.equal(fir.length,2048*2048*3);
 const levels=mipChain(fir.filter((_,i)=>i%3===0),2048);
 verify(0,levels);
 verify(1,levels);
});
