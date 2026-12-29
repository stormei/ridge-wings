import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {labShader} from '../src/scenery/water/lab-surface.js';
let scene;
test.beforeEach(()=>{scene=new Scene(new NullEngine());});
test.afterEach(()=>scene.getEngine().dispose());
import assert from 'node:assert/strict';
import {WaterSystem} from '../src/scenery/water/WaterSystem.ts';
import {createShowcaseFjord} from '../src/showcase/showcase-fjord.js';
import {createSummerFjordController} from '../src/scenery/water/summer/controller.js';
import {createShortSpectrumSeed,SHORT_SPECTRUM} from '../src/scenery/water/summer/short-spectrum.js';
import {gravityWave,CREST_BANDS} from '../src/scenery/water/summer/scale.js';
import {VIDEO_WATER_TUNING} from '../src/scenery/water/summer/profile.js';
import {partitionVariance,sunSlopeVariance,SOLAR_SLOPE_VARIANCE} from '../src/scenery/water/summer/sun-physics.js';
import {longSpectrumVariance} from '../src/scenery/water/summer/optics.js';
import {resolveWaterSelection} from '../src/scenery/water/WaterTuning.ts';

test('summer profile uses physical metre/second wave phase and bounded centimetre crests',()=>{
 assert.equal(VIDEO_WATER_TUNING.waveSize,1);assert.equal(VIDEO_WATER_TUNING.waveSpeed,1);
 assert.deepEqual(resolveWaterSelection('summer',null,[]).tuning.coarse,VIDEO_WATER_TUNING.coarse);
 for(const band of CREST_BANDS){const wave=gravityWave(band.wavelengthM);assert.ok(band.amplitudeM<.03);assert.ok(wave.periodS>1.5&&wave.periodS<3);assert.ok(Math.abs(wave.omega**2-9.81*wave.k*Math.tanh(wave.k*80))<1e-12);}
});
test('short wave spectrum is deterministic and shares a finite wind variance budget',()=>{
 const a=createShortSpectrumSeed(),b=createShortSpectrumSeed();assert.deepEqual(a.data,b.data);
 assert.equal(SHORT_SPECTRUM.domainM,.75);assert.ok(Math.abs(a.full[0]+a.full[1]-1)<1e-6);
 const long=longSpectrumVariance();
 for(const wind of [.2,3.6,6.2,12]){const v=sunSlopeVariance(wind),total=[v.along-SOLAR_SLOPE_VARIANCE,v.cross-SOLAR_SLOPE_VARIANCE],p=partitionVariance(total,long,a.full);
  assert.ok(p.gain2>=0);assert.ok(p.residual.every(x=>Number.isFinite(x)&&x>=SOLAR_SLOPE_VARIANCE));}
assert.ok(a.filtered.every((v,i)=>v<a.full[i]&&v>0));
});
test('real production shader composes the GLSL solar model and restores Standard without geometry drift',()=>{
 const template=createShowcaseFjord(scene,()=>0,new Promise(()=>{}),()=>{},()=>null,{gameplayShading:true});
 const flat=template.mesh.geometry,system=new WaterSystem(template.mesh.material,new Vector3(.2,.6,.7).normalize()),controller=createSummerFjordController(template.mesh,new FreeCamera("view",Vector3.Zero(),scene));
 system.setMode('summer');system.setTuning(VIDEO_WATER_TUNING);controller.setEnabled(true);
 const make=()=>(labShader());
 let shader=make();template.mesh.material.onBeforeCompile(shader,{});
 assert.ok(shader.fragmentShader.includes('summerSun(directLight.direction'));
 assert.ok(!shader.fragmentShader.includes('rwGlintQ='));assert.ok(!shader.fragmentShader.includes('rwClusterNoise='));
 assert.ok(shader.vertexShader.includes('crestSample(world)'));
 assert.ok(shader.fragmentShader.includes('crestDepth*2.-1.'));assert.ok(!shader.fragmentShader.includes('vec2(.5,-.5)'));
 assert.equal(template.mesh.geometry.getTotalIndices()/3,32768);
 assert.equal(template.mesh.subMeshes[0].indexCount,98304);
 system.setMode('standard');controller.setEnabled(false);shader=make();template.mesh.material.onBeforeCompile(shader,{});
 assert.equal(template.mesh.geometry,flat);assert.ok(!shader.fragmentShader.includes('summerSun('));
 assert.ok(!flat.isDisposed());assert.equal(template.mesh.subMeshes[0].indexCount,6);
 controller.dispose();system.dispose();template.dispose();
});
