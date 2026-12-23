import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {decodeRgbPng} from './decode-rgb-png.mjs';

// Keep the full screenshots local. Compare 50 px patches so loss of fine
// canopy texture can be detected even with the same average colour.
export function signature(png){
  const {width,height,channels,out}=decodeRgbPng(png);
  assert.equal(width,1100);
  assert.equal(height,700);
  const cells=new Float64Array(22*14*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=(y*width+x)*channels,cell=4*(Math.floor(y/50)*22+Math.floor(x/50));
    for(let c=0;c<3;c++){
      const value=out[index+c];
      cells[cell+c]+=value;
      if(x)cells[cell+3]+=Math.abs(value-out[index+c-channels]);
      if(y)cells[cell+3]+=Math.abs(value-out[index+c-width*channels]);
    }
  }
  const patches=Buffer.from(cells.map(v=>Math.min(255,Math.round(v/2500))));
  return {sha256:createHash('sha256').update(png).digest('hex'),patches:patches.toString('base64')};
}
