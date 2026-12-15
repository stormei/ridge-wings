import test from 'node:test';
import assert from 'node:assert/strict';
import {createElevationNormals,applyElevationNormals} from '../src/scenery/terrain/terrain-elevation-normals.js';

test('elevation normals preserve world-space slope and north/south orientation',async()=>{
 let yields=0;
 const field=await createElevationNormals({bounds:{minX:10,maxX:90,minZ:-40,maxZ:120},size:32,sample:(x,z)=>x*.2-z*.4,yieldWork:async()=>{yields++;}});
 const data=field.texture.image.data,length=Math.hypot(.2,1,.4),expected=[-.2/length,1/length,.4/length];
 for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)assert.ok(Math.abs((data[i+k]/255*2-1)-expected[k])<.005);
 assert.ok(yields>=2);assert.equal(field.texture.generateMipmaps,true);field.texture.dispose();
});
test('flat ground points upward and normal shader precedes existing detail',async()=>{
 const field=await createElevationNormals({bounds:{minX:0,maxX:10,minZ:0,maxZ:10},size:8,sample:()=>120,yieldWork:async()=>{}});
 assert.equal(field.texture.image.data[1],255);
 const shader={uniforms:{},fragmentShader:'#include <normal_fragment_maps>\nnormal=detailNormal;'};
 applyElevationNormals(shader,field);
 assert.equal(shader.uniforms.terrainNormalSize.value,8);
 assert.ok(shader.fragmentShader.indexOf('mat3(viewMatrix)')<shader.fragmentShader.indexOf('normal=detailNormal'));
 field.texture.dispose();
});
test('toggle shares a live uniform across materials and skips relief when off',()=>{
 const enabled={value:1},field={bounds:{minX:0,minZ:0,maxX:10,maxZ:10},size:512,texture:{}};
 const shaders=[0,1].map(()=>({uniforms:{},fragmentShader:'#include <normal_fragment_maps>'}));
 for(const shader of shaders)applyElevationNormals(shader,field,enabled);
 enabled.value=0;
 for(const shader of shaders){assert.equal(shader.uniforms.terrainReliefEnabled.value,0);assert.match(shader.fragmentShader,/if\(terrainReliefEnabled>\.5\)/);}
});
