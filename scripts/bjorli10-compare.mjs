// Compare matched static poses. Pixel differences include sky motion and
// temporal sampling, so inspect flagged pairs before attributing a change.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {decodeRgbPng} from './decode-rgb-png.mjs';
const [, ,before,after]=process.argv;
for(const id of [before,after])assert.ok(id&&/^[\w-]+$/.test(id));
const path=(id,file)=>'tmp/bjorli10/'+id+'/'+file;
const load=async id=>JSON.parse(await readFile(path(id,'views.json'),'utf8'));
const [reference,candidate]=await Promise.all([load(before),load(after)]);
assert.equal(reference.version,candidate.version);
assert.deepEqual(reference.viewport,candidate.viewport);
assert.deepEqual([...reference.errors,...candidate.errors],[]);
const pairs=[];
for(const frame of candidate.frames){
 const {file}=frame;
 assert.match(file,/^[a-z]+-[a-z]+\.png$/);
 const original=reference.frames.find(item=>item.file===file);
 assert.ok(original,file);
 for(const k of ['settings','pose','renderer','lods','resolution'])assert.deepEqual(frame[k],original[k],file+' '+k);
 const [a,b]=await Promise.all([before,after].map(async id=>decodeRgbPng(await readFile(path(id,file)))));
 const count=a.width*a.height;
 assert.equal(count,1280*800);
 assert.equal(b.width,a.width);
 assert.equal(b.height,a.height);
 let delta=0,large=0;
 for(let i=0;i<count;i++){
  let peak=0;
  for(let c=0;c<3;c++){
   const error=Math.abs(a.out[i*a.channels+c]-b.out[i*b.channels+c]);
   delta+=error;
   peak=Math.max(peak,error);
  }
  if(peak>32)large++;
 }
 pairs.push({file,meanAbsoluteError:delta/(3*count),fractionOver32:large/count,
  treesBefore:original.visible,treesAfter:frame.visible,failed:frame.terrain.failed});
}
assert.ok(pairs.length);
pairs.sort((a,b)=>b.meanAbsoluteError-a.meanAbsoluteError);
const html=`<!doctype html><meta charset="utf-8"><title>Bjorli comparison</title>
<style>body{background:#13212a;color:white;font:16px system-ui;margin:24px}header{position:sticky;top:0;padding:12px;background:#13212a;z-index:2}
input{width:50%}main{max-width:1280px}section{position:relative}img{display:block;width:100%}img+img{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split,50%))}</style>
<header>${before} <input aria-label="Split" type="range" oninput="document.body.style.setProperty('--split',this.value+'%')"> ${after}</header>
<main>${pairs.map(({file,meanAbsoluteError})=>`<h3>${file} · mean RGB difference ${meanAbsoluteError.toFixed(2)} / 255</h3><section><img src="../${before}/${file}"><img src="${file}"></section>`).join('')}</main>`;
await writeFile(path(after,'compare.html'),html);
await writeFile(path(after,'compare.json'),JSON.stringify({before,after,pairs},null,2));
console.log(pairs.length,'matched pairs',pairs.slice(0,3));
