import test from 'node:test';
import assert from 'node:assert/strict';
import {createDrapedRoadGeometry,createRunwayMarkings} from '../src/scenery/scenery-surfaces.js';
test('road shoulders follow longitudinal slope and crossfall with upward faces',()=>{
 const height=(x,z)=>x*.1+z*.2,g=createDrapedRoadGeometry([[0,0,100,0,6,false]],height),p=g.attributes.position,n=g.attributes.normal;
 assert.equal(p.count,12);
 for(let i=0;i<p.count;i++){assert.ok(Math.abs(p.getY(i)-height(p.getX(i),p.getZ(i))-.12)<1e-5);assert.ok(n.getY(i)>0)}
 assert.equal(g.attributes.color.count,p.count);g.dispose();
});
test('degenerate roads produce no triangles',()=>{const g=createDrapedRoadGeometry([[0,0,0,0,5,false]],()=>0);assert.equal(g.index.count,0)});
test('runway paint is a single indexed mesh within the original runway footprint',()=>{
 const g=createRunwayMarkings(12,850),p=g.attributes.position;
 for(let i=0;i<p.count;i++){assert.ok(Math.abs(p.getX(i))<=6);assert.ok(Math.abs(p.getZ(i))<=425);assert.ok(g.attributes.normal.getY(i)>.99)}
 assert.equal(g.index.count,(15+2)*6);
});
