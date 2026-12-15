import test from 'node:test';
import assert from 'node:assert/strict';
import {createInstrumentLensGeometry} from '../src/aircraft/ask21/ask21-instrument-glass.js';
test('lens dome has intermediate rings and continuous front-facing normals',()=>{
 const g=createInstrumentLensGeometry(.04),p=g.attributes.position,n=g.attributes.normal;
 assert.equal(p.count,257);assert.equal(g.index.count/3,448);
 assert.ok(p.getZ(0)>.0005);assert.ok(p.getZ(65)>0&&p.getZ(65)<p.getZ(0));
 for(let i=0;i<n.count;i++)assert.ok(Number.isFinite(n.getZ(i))&&n.getZ(i)>.98);
 assert.ok(Math.abs(p.getZ(p.count-1))<1e-9);g.dispose();
});
