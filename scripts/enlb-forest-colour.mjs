// Compare fixed grove poses and optional local reference JPEGs. Colours are display values, not reflectances.
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const samples={
 entry:[0,[[12,22,302,223],[844,90,1050,230]]],
 spruce:[195,[[540,275,766,527]]],
 clearing:[300,[[20,495,190,565],[341,487,468,580]]],
 broadleaf:[450,[[546,305,763,457]]],
 stand:[585,[[105,267,636,311],[648,271,843,310]]],
};
const decode=s=>decodeRgbPng(readFileSync(s));
const pct=(v,p=.5)=>v.sort((a,b)=>a-b)[Math.floor(v.length*p)];
const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const round=x=>+x.toFixed(4);
function color(img,boxes){
 const {width,height,out,channels}=img, rows=[];
 let n=0;
 for(const [x1,y1,x2,y2] of boxes)for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
  assert(x<width&&y<height);
  const i=(width*y+x)*channels,r=out[i],g=out[i+1],b=out[i+2];n++;
  const ylin=.2126*lin(r/255)+.7152*lin(g/255)+.0722*lin(b/255);
  const value=Math.max(r,g,b),chroma=value-Math.min(r,g,b);
  if(2*g-r-b<=10||value<25||b>=g)continue;
  const hue=g>=r?120+60*(b-r)/chroma:60*(g-b)/chroma;
  rows.push([r,g,b,r/g,b/g,hue,chroma/value,ylin]);
 }
 assert.ok(rows.length,"Empty vegetation crop");
 const m=(i,p)=>pct(rows.map(a=>a[i]),p);
 return {n,kept:round(rows.length/n),rgb:[m(0),m(1),m(2)],RG:round(m(3)),BG:round(m(4)),hue:Math.round(m(5)),sat:round(m(6)),Y:[.1,.5,.9].map(p=>round(m(7,p)))};
}
function silhouette(img,boxes){
 const {out,width,channels}=img;
 const sky=(x,y)=>{const i=(x+y*width)*channels;return out[i+2]>130&&out[i+2]>out[i]+8&&out[i+2]>out[i+1];};
 let n=0,coverage=0,edges=0,islands=0,short=0;
 for(const [x1,y1,x2,y2] of boxes)for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
  const s=sky(x,y),l=sky(x-1,y),r=sky(x+1,y),a=sky(x,y-1),b=sky(x,y+1);
  n++;coverage+=+!s;edges+=+(s!==r)+(s!==b);short+=+(s!==l&&s!==r)+(s!==a&&s!==b);
  islands+=+(s!==l&&s!==r&&s!==a&&s!==b);
 }
 return {n,nonSky:round(coverage/n),edgePerK:round(edges*1e3/n),lonelyPerK:round(islands*1e3/n),singleRunFraction:round(short/edges)};
}
for(const [id,boxes] of [['aerial',[[275,397,355,448],[523,415,597,467],[122,338,217,366]]],['aerial2',[[15,390,263,470],[340,304,429,336],[12,292,134,320]]]]){
 if(!existsSync('tmp/b10/references/'+id+'.jpg')){console.warn('No local reference',id);continue;}
 const im=decodeRgbPng(execFileSync('ffmpeg',['-loglevel','error','-i','tmp/b10/references/'+id+'.jpg','-pix_fmt','rgb24','-c:v','png','-f','image2pipe','-'],{maxBuffer:3e6}));
 console.log('reference',id,JSON.stringify(color(im,boxes)));
}
for(const [id,boxes] of [['hotel',[[150,5,262,54],[277,46,346,68],[127,180,228,246]]],['hut2',[[16,142,44,161],[257,126,330,151],[407,104,513,128]]]]){
 if(!existsSync('tmp/b10/references/'+id+'.jpg')){console.warn('No local reference',id);continue;}
 const im=decodeRgbPng(execFileSync('ffmpeg',['-loglevel','error','-i','tmp/b10/references/'+id+'.jpg','-pix_fmt','rgb24','-c:v','png','-f','image2pipe','-'],{maxBuffer:18e6}));
 console.log('reference',id,JSON.stringify(color(im,boxes.map(box=>box.map(x=>Math.round(x*im.width/680))))));
}
for(const build of process.argv.slice(2)){
 assert.match(build,/^[a-zA-Z0-9_-]+$/);
 const info=JSON.parse(readFileSync('tmp/bjorli10/'+build+'/lowpass.json','utf8'));
 assert.equal(info.route,'forest');
 assert.deepEqual(info.errors,[]);
 for(const [name,[frame,boxes]] of Object.entries(samples)){
  const im=decode('tmp/bjorli10/'+build+'/'+frame+'.png');
  assert.equal(im.width,1280);assert.equal(im.height,800);
  console.log(build,name,JSON.stringify(color(im,boxes)));
  if(frame===195)console.log(build,'skyBoundary',JSON.stringify(silhouette(im,[[712,10,1050,218]])));
  if(frame===450)console.log(build,'skyTips',JSON.stringify(silhouette(im,[[104,100,667,232]])));
 }
}
