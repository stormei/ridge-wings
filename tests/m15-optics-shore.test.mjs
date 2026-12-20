import test from 'node:test';
import assert from 'node:assert/strict';
import {lakeIOR,lakeOpticsWGSL} from '../src/rendering/babylon/lake-optics.js';

test('upwind bank discrimination survives camera rotation and grazing foreshortening',()=>{
 const dot=([x,z],[u,v])=>x*u+z*v;
 for(const dx of [[1,0],[-.5,.12],[.001,.002]])for(const dy of [[.2,.9],[3,-2],[-.5,.25]]){
  const det=dx[0]*dy[1]-dx[1]*dy[0];
  for(const slope of [[1,0],[0,-1],[.6,.8],[0,0]]){
   const u=dot(dx,slope),v=dot(dy,slope);
   const k=Math.sign(det)/Math.max(Math.abs(det),.000001);
   const gradient=[(u*dy[1]-v*dx[1])*k,(v*dx[0]-u*dy[0])*k];
   assert(Math.hypot(gradient[0]-slope[0],gradient[1]-slope[1])<1e-9);
  }
 }
 assert.match(lakeOpticsWGSL,/dpdx\(shoreM\)\*vec2f\(dy.y,-dy.x\)\+dpdy\(shoreM\)\*vec2f\(-dx.y,dx.x\)/);
 assert.match(lakeOpticsWGSL,/dot\(gradient,down\)/);
 assert.match(lakeOpticsWGSL,/fade\*smoothstep\(0\.,1\.9,speed\)/);
});

test('optical path stays bounded at the horizon and the maximum shelf fits the field',()=>{
 let last=0;
 for(let i=0;i<=90;i++){
  const path=1/Math.sqrt(1-(Math.sin(i*Math.PI/180)/lakeIOR)**2);
  assert(path>=last&&path<=1/.65);
  last=path;
 }
 assert(last>1.5);
 assert.match(lakeOpticsWGSL,/bedDepth\*mix\(1\.,1\.\/max\(\.65,-solar.y\)/);
 assert.match(lakeOpticsWGSL,/let shelfWidth=clamp\(.*5\.,126\.\)/);
 assert.match(lakeOpticsWGSL,/dpdx\(bedUV\)/);
});
