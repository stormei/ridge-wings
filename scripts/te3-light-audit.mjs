// Fixed image-space regions in the pinned Bjorli inspection views.
// These are appearance diagnostics. They include non-tree pixels and
// come after tone mapping. They cannot establish scene illuminance.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const regions={
 bank:[[60,221,76,274],[90,154,162,224],[929,102,947,239],[416,59,438,109],[325,270,403,339]],
 rauma:[[868,212,880,247],[900,149,967,229],[1056,54,1120,118],[433,345,488,401]]
};
const linear=Array.from({length:256},(_,b)=>b<11?b/3294.6:((b+14.025)/269.025)**2.4);
function sample({out,width,channels},[x,y,right,bottom]){
 const values=[];
 for(let j=y;j<bottom;j++)for(let i=x;i<right;i++){
  const t=(j*width+i)*channels;
  values.push(.2126*linear[out[t]]+.7152*linear[out[t+1]]+.0722*linear[out[t+2]]);
 }
 values.sort((a,b)=>a-b);
 const quantile=p=>+values[Math.floor(values.length*p)].toFixed(5);
 return {p10:quantile(.1),median:quantile(.5),p90:quantile(.9),
  below004Percent:+(100*values.filter(v=>v<.004).length/values.length).toFixed(1)};
}

const labels=process.argv.slice(2);
assert.equal(labels.length,2,'Pass the two production capture labels');
const rows=[];
for(const [view,boxes] of Object.entries(regions)){
 let reference;
 for(const label of labels){
  assert.match(label,/^[\w-]+$/);
  const path='tmp/visual/'+label+'/bjorli-'+view+'/';
  const {errors,s,effective}=JSON.parse(readFileSync(path+'capture.json','utf8'));
  assert.deepEqual(errors,[]);
  reference??={s,effective};
  assert.deepEqual({s,effective},reference,'Capture poses or lighting differ');
  const image=decodeRgbPng(readFileSync(path+'frame.png'));
  assert.deepEqual([image.width,image.height],[1280,800]);
  for(const box of boxes)rows.push({view,label,box:box.join(','),...sample(image,box)});
 }
}
console.table(rows);
