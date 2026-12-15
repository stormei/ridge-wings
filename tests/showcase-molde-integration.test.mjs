import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {createMoldeLandmarks} from '../src/scenery/molde/molde-landmarks.js';
import {SHOWCASE_SITE} from '../src/showcase/showcase-terrain.js';

test('gameplay landmarks accept the showcase origin and parent visibility',()=>{
 const parent=new THREE.Group();parent.visible=false;
 const landmarks=createMoldeLandmarks(parent,SHOWCASE_SITE,()=>25);
 landmarks.update(1);
 assert.equal(parent.children.length,32);
 assert.equal(parent.visible,false);
 for(const model of parent.children){
  assert.ok(model.visible);
  assert.ok(model.position.x<-30000&&model.position.z<-40000,'position uses Bjorli showcase origin, not airport origin');
  assert.ok(Math.abs(model.position.y-24.6)<.06);
 }
 landmarks.dispose();assert.equal(parent.children.length,0);
});

test('Molde uses the shared cloud profile and weather-aware water in both reels',()=>{
 const demo=readFileSync(new URL('../src/ui/landing/about-demo.js',import.meta.url),'utf8');
 const environment=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 const fjord=readFileSync(new URL('../src/showcase/showcase-fjord.js',import.meta.url),'utf8');
 // The showcase and landing reel both configure the shared Babylon sky.
 // The chapter chooses its own layer and the landing shot can override it.
 assert.match(demo,/createEnvironment\([^;]*skyShowcase:\s*true/);
 assert.match(demo,/environment\.setCloudLayer\(landing\s*\?\s*landingCloudBase\s*:[^;]*chapter\.index\s*===\s*2\b/);
 assert.match(demo,/environment\.setCloudLayer\(weather\?\.base\s*\?\?\s*landingCloudBase,\s*weather\?\.depth/);
 assert.match(environment,/sky\.update\(\{[^}]*\bweather\b/);
 assert.match(environment,/getAircraftWeather:\s*position\s*=>\s*aircraftWeather\(\{\s*\.\.\.weather\b/);
 assert.match(demo,/gameplayShading:true,getWeather:environment.getAircraftWeather/);
 assert.match(demo,/const inMolde=chapter.index===2\|\|landingFjord/);
 assert.match(demo,/moldeScenery.visible=inMolde/);
 assert.match(fjord,/const gameplayShading=!!options.geometry\|\|!!options.gameplayShading/);
 assert.match(fjord,/createWaterReflectionComposite\(reflectionSize,\{gameplay:gameplayShading[,}]/);
 assert.match(demo,/p.name==='My fjord water2'/);
});
