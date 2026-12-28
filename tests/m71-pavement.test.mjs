import test from 'node:test';
import assert from 'node:assert/strict';
import {runwayPavement,runwayPaint,contactY} from '../src/flight/runway-pavement.js';

for(const [width,length] of [[12,850],[45,2220],[10,800],[15,520],[30,1000],[18,1000],[15,1000],[30,900],[80,950],[30,1380]]){
 test(`Runway ${width} × ${length} keeps the UV footprint and closes all four edges`,()=>{
  const {position:p,uv}=runwayPavement(width,length).attributes;
  for(let i=0;i<p.count;i++){
   const x=Math.abs(p.getX(i)),z=Math.abs(p.getY(i));
   if(x>width/2||z>length/2){
    assert.ok(p.getZ(i)<0);
   }else{
    assert.equal(p.getX(i),(uv.getX(i)-.5)*width);
    assert.equal(p.getY(i),(uv.getY(i)-.5)*length);
    assert.ok(p.getZ(i)>.04&&p.getZ(i)<.051);
   }
  }
  for(const i of [1,4,7,13])assert.ok(p.getZ(i)<0);
  for(const i of [5,6,9,10])assert.equal(p.getZ(i),Math.fround(.05));
  const paint=runwayPaint(width,length).attributes.position;
  for(let i=0;i<paint.count;i++)assert.ok(paint.getY(i)>p.getZ(5)&&paint.getY(i)<contactY);
 });
}
