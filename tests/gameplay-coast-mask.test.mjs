import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {coastWorldBounds,withinCoastBounds,attachCoastUniforms,coastMaskGLSL,coastalRenderHeight,regionalTileAt,REGIONAL_COAST_BOUNDS} from '../src/scenery/water/gameplay-coast-mask.js';
test('long-flight coverage includes surrounding fjords and matches generated assets',()=>{
 const root=new URL('../public/scenery/molde-longflight/',import.meta.url);
 const manifest=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8'));
 for(const key of ['west','south','east','north'])assert.equal(manifest[key],REGIONAL_COAST_BOUNDS[key]);
 assert.ok(Math.abs((manifest.east-manifest.west)/manifest.cols/manifest.size-.16/2048)<1e-12);
 for(const site of [{lat:62.47,lon:6.15},{lat:62.10,lon:7.20},{lat:61.90,lon:6.0},{lat:62.9,lon:7.73}]){
  const {col,row}=regionalTileAt(site,0,0);
  assert.ok(col>=0&&col<manifest.cols&&row>=0&&row<manifest.rows);
  assert.ok(existsSync(new URL(`${col}-${row}.png`,root)));
 }
});
test('regional tiles cover Molde and use world-anchored geographic bounds',()=>{
 const site={lat:62.745594,lon:7.267617};
 assert.deepEqual(regionalTileAt(site,0,0),{col:13,row:3});
 const b=coastWorldBounds(site,REGIONAL_COAST_BOUNDS);
 assert.ok(b.z>187000&&b.w>160000);
 assert.ok(withinCoastBounds(b,0,0));
 assert.match(coastMaskGLSL,/coastDetail8/);
 assert.match(coastMaskGLSL,/2050/);
});
test('coastal land clears water even on lowered distant terrain without lifting runway',()=>{
 const origin=3,water=.04-origin;
 for(const elevation of [-.5,0,.04,.5,1])assert.ok(coastalRenderHeight(elevation-origin,origin)-.75>water+.5);
 assert.equal(coastalRenderHeight(0,origin),0);
 assert.equal(coastalRenderHeight(120,origin),120);
});
test('Molde coast is georeferenced relative to gameplay, not showcase origin',()=>{
 const b=coastWorldBounds({lat:62.745594,lon:7.267617});
 assert.ok(withinCoastBounds(b,0,0));
 assert.ok(!withinCoastBounds(b,b.x-1,0));
 assert.ok(!withinCoastBounds(b,0,b.y+b.w+1));
 assert.ok(b.z>33000&&b.z<34000);assert.ok(b.w>28000&&b.w<30000);
});
test('unknown coverage does not repeat coastline edge; uniforms are shared',()=>{
 const coast={mask:{value:null},bounds:{value:null},loaded:{value:0}},shader={uniforms:{},fragmentShader:'void main(){}'};
 attachCoastUniforms(shader,coast);
 assert.equal(shader.uniforms.coastReady,coast.loaded);
 assert.match(coastMaskGLSL,/return -1/);
 assert.match(coastMaskGLSL,/1\.-uv.y/);
});
