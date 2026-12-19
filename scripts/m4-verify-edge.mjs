// Probe the fixed rapid-return edge in the regional 1280×720 cockpit view.
// Use the paired pane-isolation captures first, followed by historical views.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const files=process.argv.slice(2);
assert.ok(files.length>=2,'Supply glass.png bare.png [return.png ...]');
const values=files.map(file=>{
 const {width,height,out,channels}=decodeRgbPng(readFileSync(file));
 assert.deepEqual([width,height],[1280,720]);
 function luma(x,y){
  const i=(x+y*width)*channels;
  return .2126*out[i]+.7152*out[i+1]+.0722*out[i+2];
 }
 let jump=0;
 for(let y=150;y<=230;y++)jump+=luma(650,y)-luma(649,y);
 return {file,meanDelta:jump/81};
});
console.table(values);
assert.ok(Math.abs(values[1].meanDelta)<Math.abs(values[0].meanDelta),'No reduction when hiding panes');
