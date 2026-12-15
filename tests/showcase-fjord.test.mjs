import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import * as THREE from 'three';
import {createShowcaseFjord,createFjordMask,featherFjordMask,FJORD_BOUNDS} from '../src/showcase/showcase-fjord.js';
import {SHOWCASE_SITE} from '../src/showcase/showcase-terrain.js';
import {aircraftWeather} from '../src/aircraft/aircraft-weather.js';
import {GAMEPLAY_REFLECTION_QUALITY} from '../src/scenery/water/reflection-quality.js';
test('higher-fidelity reflection keeps cloud cost independent and existing filter footprint',()=>{
 const quality=GAMEPLAY_REFLECTION_QUALITY;
 assert.equal(quality.terrainSize,768);
 assert.equal(quality.cloudOutputSize*quality.cloudResolutionScale,512);
 const water=createShowcaseFjord(new THREE.Scene(),()=>0,new Promise(()=>{}),()=>{},()=>null,{geometry:new THREE.PlaneGeometry(10,10),reflectionSize:quality.terrainSize});
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 water.mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.fjordReflection.value.image.width,768);
 assert.equal(shader.uniforms.fjordReflectionLodBias.value,Math.log2(768/1024));
 water.dispose();
});
test('water weather reduces sunlight without dimming reflected clouds twice',()=>{
 let cover=1;
 const fjord=createShowcaseFjord(new THREE.Scene(),()=>0,new Promise(()=>{}),()=>{},()=>null,{
  getWeather:position=>aircraftWeather({cover,highCover:0,base:1600,depth:1400,altitude:position.y,sunHeight:.8})
 });
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 fjord.mesh.material.onBeforeCompile(shader);
 const stop=new Error('Stop before GPU capture');
 const sample=()=>assert.throws(()=>fjord.mesh.onBeforeRender({getRenderTarget(){throw stop;}}),error=>error===stop);
 sample();
 assert.ok(shader.uniforms.fjordWeatherDirect.value<.1);
 assert.equal(shader.uniforms.fjordWeatherDiffuse.value,1.3);
 cover=0;
 for(let i=1;i<=40;i++){fjord.setTime(i*.1);sample();}
 assert.ok(shader.uniforms.fjordWeatherDirect.value>.99);
 assert.ok(shader.uniforms.fjordWeatherDiffuse.value<1.01);
 assert.ok(shader.fragmentShader.includes('reflectedLight.directSpecular*=fjordWeatherDirect'));
 assert.ok(shader.fragmentShader.includes('reflectedLight.directDiffuse*=fjordWeatherDirect'));
 assert.ok(shader.fragmentShader.includes('reflectedLight.indirectDiffuse*=fjordWeatherDiffuse'));
 assert.ok(shader.fragmentShader.includes('reflected*waterFresnel*reflectionStrength'));
 fjord.dispose();
});
test('gameplay reuses the shader without loading the Molde mask',async()=>{
 const scene=new THREE.Scene(),geometry=new THREE.PlaneGeometry(100,100);
 const water=createShowcaseFjord(scene,()=>{throw new Error('Unexpected terrain mask sampling');},Promise.resolve(),()=>{},()=>null,{geometry,reflectionSize:512});
 assert.equal(await water.ready,true);
 assert.equal(water.mesh.geometry,geometry);
 assert.equal(water.mesh.material.polygonOffset,false,'sea must not be depth-biased over coastal land');
 assert.equal(water.mesh.material.depthTest,true);
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 water.mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.fjordMask.value.image.width,1);
 assert.equal(shader.uniforms.fjordReflection.value.image.width,512);
 assert.equal(shader.uniforms.fjordReflectionLodBias.value,-1);
 assert.equal(shader.uniforms.fjordGameplay.value,1);
 assert.ok(shader.fragmentShader.includes('1.-smoothstep(.25,1.2,footprint)'));
 assert.ok(shader.fragmentShader.includes('waterSlope+=w.xy/k*amplitude*cos(phase)*normalResolved'));
 assert.ok(shader.fragmentShader.includes('lostVariance+=.5*amplitude*amplitude*(1.-resolved*resolved)'));
 assert.ok(shader.fragmentShader.includes('waterFallback=totalDiffuse*bodyReturn'));
 assert.ok(shader.fragmentShader.includes('step(.0001,fjordProjected.w)'));
 water.setWind(0,90);assert.ok(shader.uniforms.fjordWaves.value.every(w=>w.z===0));
 assert.equal(shader.uniforms.fjordWindRoughness.value,0);
 water.setWind(15,180);assert.ok(shader.uniforms.fjordWaves.value.some(w=>w.z>0));
 assert.equal(shader.uniforms.fjordWindRoughness.value,1);
 assert.ok(Math.abs(shader.uniforms.fjordWindDirection.value.x)<1e-8);
 assert.ok(Math.abs(shader.uniforms.fjordWindDirection.value.y+1)<1e-8);
 assert.ok(shader.fragmentShader.includes('vec3 slopeView=mat3(viewMatrix)'));
 assert.ok(shader.fragmentShader.includes('textureSize(fjordReflection,0)'));
 assert.ok(shader.fragmentShader.includes('reflectionLod=max(reflectionLod,footprintLod*fjordGameplay)'));
 water.setWind(NaN,180);assert.ok(Number.isFinite(shader.uniforms.fjordWindRoughness.value));
 water.setTime(42);assert.equal(shader.uniforms.fjordTime.value,42);
 water.dispose();assert.equal(scene.children.length,0);
});
test('wind lanes drive roughness and sample a mip-filtered reflection composite',()=>{
 const scene=new THREE.Scene();
 const fjord=createShowcaseFjord(scene,()=>0,new Promise(()=>{}));
 const material=scene.children[0].material;
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('vec2 windDomain=windPatch+windWarp*1.7'));
 assert.ok(shader.fragmentShader.includes('mix(.25,1.68,gust)'));
 assert.ok(shader.fragmentShader.includes('mix(.035,.18,gust)'));
 assert.ok(shader.fragmentShader.includes('bodyReturn=mix(.70,.43,gust)'));
 assert.ok(shader.fragmentShader.includes('+reflectedLight.directSpecular+'));
 assert.ok(shader.fragmentShader.includes('textureLod(fjordReflection,sampleUv,reflectionLod)'));
 assert.ok(!shader.fragmentShader.includes('terrainCoverage*1.5'));
 assert.equal(shader.uniforms.fjordReflection.value.generateMipmaps,true);
 assert.equal(shader.uniforms.fjordReflectionLodBias.value,0);
 assert.equal(shader.uniforms.fjordGameplay.value,0);
 assert.equal(shader.uniforms.fjordReflection.value.minFilter,THREE.LinearMipmapLinearFilter);
 fjord.update(123,false);assert.equal(shader.uniforms.fjordTime.value,123);
 fjord.dispose();assert.equal(scene.children.length,0);
});
test('bundled OSM mask has north-up coastline and preserves land and fjord',()=>{
 const png=readFileSync(new URL('../public/scenery/molde/water-mask.png',import.meta.url));
 const size=8192;assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 const chunks=[];for(let offset=8;offset<png.length;){const length=png.readUInt32BE(offset);if(png.toString('ascii',offset+4,offset+8)==='IDAT')chunks.push(png.subarray(offset+8,offset+8+length));offset+=length+12;}
 const pixels=inflateSync(Buffer.concat(chunks)),b=FJORD_BOUNDS;
 const sample=(lat,lon)=>{const x=Math.floor((lon-b.west)/(b.east-b.west)*size),y=Math.floor((b.north-lat)/(b.north-b.south)*size);assert.equal(pixels[y*(size+1)],0);return pixels[y*(size+1)+1+x];};
 assert.ok(pixels.some(v=>v>0&&v<255),'shoreline contains subpixel coverage, not binary stairs');
 assert.equal(sample(62.7377,7.159),0,'Molde town is land');
 assert.equal(sample(62.69,7.10),255,'open fjord is water');
 const source=JSON.parse(readFileSync(new URL('../public/scenery/molde/coastline.json',import.meta.url),'utf8'));
 assert.ok(source.elements.length>1000);assert.ok(source.elements.every(way=>way.tags.natural==='coastline'));
});
test('fjord mask excludes islands and isolated inland depressions',()=>{
 const b=FJORD_BOUNDS,k=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const mask=createFjordMask((x,z)=>{
  const u=(x/k+SHOWCASE_SITE.lon-b.west)/(b.east-b.west),v=(SHOWCASE_SITE.lat-z/111320-b.south)/(b.north-b.south);
  return u>.3&&u<.7&&v>.3&&v<.7?(u>.45&&u<.55&&v>.45&&v<.55?0:20):0;
 },100);
 assert.equal(mask[0],255);assert.equal(mask[40*100+40],0);assert.equal(mask[50*100+50],0);
});
test('shore feather stays inside water and leaves open water opaque',()=>{
 const data=new Uint8Array(100);for(let y=0;y<10;y++)for(let x=5;x<10;x++)data[y*10+x]=255;
 const feather=featherFjordMask(data,10);
 assert.equal(feather[44],0);assert.ok(feather[45]>0&&feather[45]<feather[46]);
 assert.ok(feather[46]>0&&feather[46]<255);assert.equal(feather[48],255);
});
test('sub-metre sea-level noise does not perforate the water mask',()=>{
 const mask=createFjordMask((x,z)=>.45+.4*Math.sin(x*.1)*Math.cos(z*.1),64);
 assert.ok(mask.every(value=>value===255));
 assert.ok(createFjordMask(()=>NaN,16).every(value=>value===0));
});

test('canopy probe sees environment-lit water without projecting the pilot view into cube faces',()=>{
 const camera=new THREE.PerspectiveCamera();
 const fjord=createShowcaseFjord(new THREE.Scene(),()=>0,new Promise(()=>{}),()=>{},()=>null,{mainCamera:camera});
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
 fjord.mesh.material.onBeforeCompile(shader);
 fjord.mesh.onBeforeRender(null,null,new THREE.PerspectiveCamera());
 assert.equal(shader.uniforms.fjordViewerProjection.value,false);
 const stop=new Error('Main reflection requested');
 assert.throws(()=>fjord.mesh.onBeforeRender({getRenderTarget(){throw stop;}},null,camera),err=>err===stop);
 assert.equal(shader.uniforms.fjordViewerProjection.value,true);
 fjord.dispose();
});
