import test from 'node:test';import assert from 'node:assert/strict';
import {importRiverWays,riverGeometry,createRiverMaterial} from '../src/scenery/water/river-water.js';
test('OSM river positions and widths preserve mapped direction',()=>{
 const data={elements:[{id:1,type:'way',tags:{waterway:'river',width:'12'},geometry:[{lat:47,lon:9},{lat:46.999,lon:9.001}]}]};
 const [r]=importRiverWays(data,{lat:47,lon:9});assert.equal(r.width,12);assert.equal(r.estimatedWidth,false);assert.ok(r.points[1][0]>0&&r.points[1][1]>0);
});
test('river surface descends with terrain and has finite upward-facing geometry',()=>{
 const g=riverGeometry({points:[[0,0],[100,0],[150,50]],width:8},(x,z)=>100-x*.02-z*.01);
 assert.ok(g.attributes.position.count>10);assert.ok(g.attributes.position.getY(0)>g.attributes.position.getY(g.attributes.position.count-1));
 for(const v of g.attributes.position.array)assert.ok(Number.isFinite(v));
 for(let i=0;i<g.attributes.normal.count;i++)assert.ok(g.attributes.normal.getY(i)>0);
 assert.ok(g.attributes.uv.getY(g.attributes.uv.count-1)>170);
});
test('water uses flow animation and no planar reflection sampler',async t=>{
 const {NullEngine}=await import('@babylonjs/core/Engines/nullEngine.js');
 const {Scene}=await import('@babylonjs/core/scene.js');
 const engine=new NullEngine(),scene=new Scene(engine),source=createRiverMaterial();
 const {material,update}=source.userData.createBabylonMaterial(scene);
 t.after(()=>{material.dispose();source.dispose();scene.dispose();engine.dispose();});
 source.uniforms.time.value=17;
 update();
 assert.equal(material.serialize().floats.seconds,17);
 assert.ok(material.options.attributes.includes('flowDirection'));
 assert.ok(!material.options.samplers.some(s=>/reflection/i.test(s)));
 assert.equal(source.depthWrite,false);
});
