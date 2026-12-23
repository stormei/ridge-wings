import assert from 'node:assert/strict';
import test from 'node:test';
import {gridAxes,expandAxes} from '../src/scenery/terrain/terrain-grid-surface.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {prepareTerrainSurface} from '../src/scenery/terrain/terrain-morph-kernel.js';

function makeGrid(segments){
 const stride=segments+1,count=stride*stride;
 const positions=new Float32Array(count*3),baseHeights=new Float32Array(count);
 for(let k=0;k<count;k++){
  const i=k%stride,j=Math.floor(k/stride);
  positions[3*k]=92054+i*3.123;
  positions[3*k+1]=-100;
  positions[3*k+2]=-41670+j*3.65+j*j*.001;
  baseHeights[k]=150+Math.sin(i*.032)*195+Math.cos(j*.31)*29;
 }
 const bounds={minX:positions[0],minZ:positions[2],maxX:positions.at(-3),maxZ:positions.at(-1)};
 return {segments,positions,baseHeights,bounds};
}

for(const segments of [128,320])test('compact '+segments+' grid preserves exact geometry across a stitched edge',()=>{
 const {positions,...job}=makeGrid(segments);
 const axes=gridAxes(positions,segments);
 assert.equal(axes.length,2*(segments+1));
 const restored=expandAxes(axes,segments);
 for(let i=0;i<positions.length;i+=3){
  assert.equal(restored[i],positions[i]);
  assert.equal(restored[i+2],positions[i+2]);
 }
 const coarse=makeGrid(segments+1);
 const expected=prepareTerrainSurface({...job,positions,index:gridIndices(segments),coarse});
 const actual=prepareTerrainSurface({...job,axes,coarse});
 assert.deepEqual(actual,expected);
});

test('arbitrary triangle cutouts retain their own indices and unsampled vertex normals',()=>{
 const job=makeGrid(1);
 const surface=prepareTerrainSurface({...job,index:new Uint16Array([0,2,1])});
 assert.deepEqual([...surface.normals.slice(-3)],[0,0,0]);
});
