// Build the green channel of the M6 spray map from Tree Small 02's CC0
// leaf. Sample in texel space. The adjacent stem lies past x=169.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync,inflateSync} from 'node:zlib';
import assert from 'node:assert/strict';

function map(name,md5){
 const path=join(process.argv[2],'leaf-'+name+'.png');
 assert.equal(createHash('md5').update(readFileSync(path)).digest('hex'),md5);
 return execFileSync('ffmpeg',['-v','error','-i',path,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:4e6});
}
const alpha=map('alpha','63199ba87a9e8928424bd8c3b8017bd0');
const color=map('diff','2c667193084725e8553062ddbdc73c7d');
const data=inflateSync(readFileSync('public/vegetation/sprays-m55.bin'));
const shoot=new Uint8Array(512*512);
function draw(x,y,value){
 if(x<5||y<5||x>=507||y>=507)return;
 const i=Math.floor(y)*512+Math.floor(x);
 shoot[i]=Math.max(shoot[i],Math.min(255,value));
}
function stem(x,y,u,v,w){
 const length=Math.ceil(Math.hypot(u-x,v-y));
 for(let j=0;j<=length;j++)for(let k=-w;k<=w;k++){
  draw(x+(u-x)*j/length+k,y+(v-y)*j/length,144);
  draw(x+(u-x)*j/length,y+(v-y)*j/length+k,144);
 }
}
let state=45791;
const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
stem(256,5,256,466,3);
for(let i=0;i<10;i++){
 const side=i%2?1:-1,base=16+i*39,x=side*(151-6*i)*(.78+.32*rand()),y=64+rand()*43;
 stem(256,base,256+x,base+y,2);
 for(let j=0;j<8;j++){
  const t=.15+.85*j/7;
  const angle=Math.atan2(y,x)+(j%2?1:-1)*(.48+rand()*.91);
  const c=Math.cos(angle),s=Math.sin(angle),light=1.65+rand()*.95;
  const scale=.34+.31*rand(),width=scale*(.52+.61*rand());
  for(let a=0;a<110;a++)for(let b=-35;b<=35;b++){
   const k=((508+Math.round(78-a*.11)+b)*1024+532+168-a)*3;
   if(alpha[k]<128)continue;
   draw(256+t*x+c*a*scale-s*b*width,base+t*y+s*a*scale+c*b*width,color[k+1]*light);
  }
 }
}
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
 const i=2*x+y*1024;
 data[(x+y*256)*4+1]=Math.round((shoot[i]+shoot[i+1]+shoot[i+512]+shoot[i+513])/4);
}
writeFileSync('public/vegetation/enlb-leaves.bin',deflateSync(data));
