import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import type {BaseTexture} from '@babylonjs/core/Materials/Textures/baseTexture.js';
import type {Color3} from '@babylonjs/core/Maths/math.color.js';
import {waveSeed,type Raster} from './raster-pass.js';
import type {Scene} from '@babylonjs/core/scene.js';

interface WaterSurface {
 color:Color3;
 userData:{waterTuning?:WaterTuning,waterTuningEnabled?:boolean,setSeparatedWaterReflection?:(enabled:boolean)=>void};
 onBeforeCompile(shader:{vertexShader:string,fragmentShader:string,uniforms:Record<string,unknown>},renderer?:Raster):void;
 customProgramCacheKey():string;
 needsUpdate:boolean;
 getScene():Scene;
}
import { FJORD_ENVIRONMENT, FJORD_OPTICS, waterWindEnergy, whitecapStrength, type WaterEnvironment, type WaterRealism, type WaterWeatherState } from './WaterEnvironment.ts';
import { WATER_UNIFORMS, WATER_ROUGHNESS, WATER_RADIANCE, sunOnlySpecularChunk } from './WaterMaterial.ts';
import {WaveSimulation} from './WaveSimulation.ts';
import {FJORD_SPECTRUM} from './OceanSpectrum.ts';
import {createSpectralFjordField} from './LabWaveField.js';
import {ADVANCED_UNIFORMS,ADVANCED_ROUGHNESS,ADVANCED_RADIANCE} from './AdvancedWater.ts';
import {REFERENCE_UNIFORMS,REFERENCE_ROUGHNESS,REFERENCE_RADIANCE} from './ReferenceWater.ts';

import {WATER_CONTROLS,normalizeWaterTuning,loadWaterDefault,type WaterTuning} from './WaterTuning.ts';

/** Retains the existing coastal mesh, fog and reflection target.
 * Standard's compile path is called unchanged and restored without mesh swaps,
 * preserving downstream shoreline hooks and resource ownership. */
export class WaterSystem {
  private mode: WaterRealism = 'standard';
  private readonly material: WaterSurface;
  private readonly baselineColor;
  private readonly uniforms;
  private readonly weather: WaterWeatherState = { windSpeedMps: 12 * .514444, windDirectionDeg: 260 };
  private readonly environment: WaterEnvironment = { ...FJORD_ENVIRONMENT };
  private previousTime: number | null = null;
  private simulation: WaveSimulation|null=null;
  private simulationB: WaveSimulation|null=null;
  private lab: ReturnType<typeof createSpectralFjordField>|null=null;
  private readonly empty;
  private smoothSpeed=12*.514444;
  private failed=false;
  private readonly tuningUniforms=Object.fromEntries(Object.entries(WATER_CONTROLS).map(([k,c])=>['we_'+k,{value:Number(c.value)}]));
  private waveSeconds=0;
  private spectrumKey='';
  constructor(material: WaterSurface, sunDirection: Vector3) {
    this.material = material;
    this.baselineColor = material.color.clone();
    this.empty=waveSeed(material.getScene(),1,new Float32Array(4));
    this.uniforms = {
      rwTime: { value: 0 }, rwWind: { value: waterWindEnergy(this.weather, this.environment) },
      rwWhitecaps:{value:0},
      rwSkyDetail:{value:1},
      rwDepth: { value: this.environment.depthMeters }, rwWindAxis: { value: new Vector2() },
      rwAbsorption: { value: new Vector3(...FJORD_OPTICS.absorption) },
      rwScattering: { value: new Vector3(...FJORD_OPTICS.scattering) },
      rwSunDirection: { value: sunDirection },
      rwSpectrum: {value:this.empty as BaseTexture},rwDomain:{value:FJORD_SPECTRUM.domainMeters},
      rwSpectrumB: {value:this.empty as BaseTexture},rwDomainB:{value:89},
    };
    this.setWeather(12,260);
    const compile = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => this.mode === 'standard' ? key() : `${key()}-${this.mode}-${this.mode==='advanced'?'restored-lab':'independent-waves'}`;
    material.onBeforeCompile = (shader, renderer?: Raster) => {
      compile(shader, renderer);
      if (this.mode === 'standard') return;
      Object.assign(shader.uniforms, this.uniforms);
      Object.assign(shader.uniforms,this.tuningUniforms);
      // The helper uses fjordHash from the shared capture adapter.
      const chunks=(this.mode==='reference'||this.mode==='summer')?[REFERENCE_UNIFORMS,REFERENCE_ROUGHNESS,REFERENCE_RADIANCE]:this.mode==='advanced'?[ADVANCED_UNIFORMS,ADVANCED_ROUGHNESS,ADVANCED_RADIANCE]:[WATER_UNIFORMS,WATER_ROUGHNESS,WATER_RADIANCE];
      shader.fragmentShader = shader.fragmentShader.replace('void main() {',Object.keys(this.tuningUniforms).map(k=>`uniform float ${k};`).join('\n')+'\n'+ chunks[0] + '\nvoid main() {');
      shader.fragmentShader = shader.fragmentShader.replace(/#include <roughnessmap_fragment>[\s\S]*?(?=#include <metalnessmap_fragment>)/, chunks[1] + '\n');
      shader.fragmentShader = shader.fragmentShader.replace(/vec3 waterWorldNormal=[\s\S]*?#include <opaque_fragment>/, chunks[2]);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', sunOnlySpecularChunk());
      shader.fragmentShader=shader.fragmentShader
       .replace('vec4 rwWaveSample(vec2 p){',`vec4 rwWaveSample(vec2 p){
 p/=we_waveSize;
 // Static, continuous world-space warping: no per-frame random flicker.
 if(we_irregularity>0.){
  vec2 warp=vec2(fjordNoise(p*.013+17.3),fjordNoise(p*.011-31.8))-.5;
  p+=warp*(12.*we_irregularity);
 }`)
       .replace('vec2 slope=a.xy+b.xy;','a.xy*=we_fine;a.zw*=we_fine*we_fine;b.xy*=we_coarse;b.zw*=we_coarse*we_coarse;\n vec2 slope=a.xy+b.xy;')
       .replace('vec2 weights=vec2(.8,.6);','vec2 weights=vec2(.8*we_fine,.6*we_coarse);')
       .replace('vec2 rwWarp=','rwPatchP/=we_patchScale;rwPatchP.x-=rwTime*we_patchMotion*sqrt(max(0.,rwWind))*.001;\n vec2 rwWarp=')
       .replace('rwPatchP*.53+12.7','rwPatchP*.53+12.7+vec2(rwTime*.008,-rwTime*.005)*we_patchEvolution')
       .replace('rwPatchP*.67-8.3','rwPatchP*.67-8.3+vec2(-rwTime*.006,rwTime*.009)*we_patchEvolution')
       .replace('rwPatchP*.63+12.7','rwPatchP*.63+12.7+vec2(rwTime*.008,-rwTime*.005)*we_patchEvolution')
       .replace('rwPatchP*.71-8.3','rwPatchP*.71-8.3+vec2(-rwTime*.006,rwTime*.009)*we_patchEvolution')
       .replace('float rwEnergy=','rwPatch=clamp(.5+(rwPatch-.5)*we_patchStrength,0.,1.);\n float rwEnergy=')
       .replace('#include <metalnessmap_fragment>','roughnessFactor=clamp(roughnessFactor*we_roughness,.04,1.);\n #include <metalnessmap_fragment>')
       .replace('rwAbsorption+rwScattering','rwAbsorption*we_absorption+rwScattering')
       .replace('rwExtinction*rwDepth','rwExtinction*we_depth')
       .replace('outgoingLight=rwBody*','outgoingLight=we_body*rwBody*')
       .replace('vec2 rwEdge=','rwReflected*=we_reflection;\n vec2 rwEdge=')
       .replace('rwWhitecaps*foamPatch','we_foam*rwWhitecaps*foamPatch')
       .replace('float rwGlintWeight=.22*','float rwGlintWeight=.22*we_sparkle*')
       .replace('material.roughness*.48','material.roughness*.48*we_sparkleWidth')
       .replace('rwBefore+(reflectedLight.directSpecular-rwBefore)*rwClusterGain','rwBefore+(reflectedLight.directSpecular-rwBefore)*rwClusterGain*we_sunStrength');
    };
    const saved=loadWaterDefault();if(saved)this.setTuning(saved.tuning);
  }
  setTuning(value:Partial<WaterTuning>):void{const tuning=normalizeWaterTuning(value);for(const [k,v] of Object.entries(tuning))this.tuningUniforms['we_'+k].value=v;this.material.userData.waterTuning=tuning;}
  setMode(value: string): WaterRealism {
    const next = value === 'summer' ? 'summer' : value === 'reference' ? 'reference' : value === 'advanced' ? 'advanced' : value === 'realistic' ? 'realistic' : 'standard';
    if (next !== this.mode) {
      this.mode = next;
      this.material.userData.waterTuningEnabled=next!=='standard';
      this.material.userData.setSeparatedWaterReflection?.(next!=='standard');
      // White input to the scattering model; Standard gets its exact colour back.
      if (next !== 'standard') this.material.color.set(1,1,1);
      else this.material.color.copyFrom(this.baselineColor);
      // Darker body return in Advanced only; keep the approved Realistic optics.
      this.uniforms.rwScattering.value.set(...FJORD_OPTICS.scattering).scaleInPlace(next==='advanced'?.85:1);
      if((next==='reference'||next==='summer'))this.uniforms.rwScattering.value.multiplyInPlace(new Vector3(1.25,1.35,1.18));
      this.releaseWaves();this.failed=false;
      const lab=next==='advanced'||(next==='reference'||next==='summer');
      this.uniforms.rwDomain.value=lab?16:FJORD_SPECTRUM.domainMeters;
      this.uniforms.rwDomainB.value=lab?60:89;
      this.material.needsUpdate = true;
    }
    return this.mode;
  }
  setWeather(knots: number, fromDegrees: number): void {
    this.weather.windSpeedMps = Math.max(0, Number.isFinite(knots) ? knots : 0) * .514444;
    this.weather.windDirectionDeg = Number.isFinite(fromDegrees) ? fromDegrees : 260;
    const angle = (this.weather.windDirectionDeg + 180) * Math.PI / 180;
    this.uniforms.rwWindAxis.value.set(Math.sin(angle), -Math.cos(angle));
  }
  setSkyDetailEnabled(enabled:boolean):void{this.uniforms.rwSkyDetail.value=enabled?1:0;}
  update(seconds: number,renderer?:Raster): void {
    const dt = this.previousTime === null ? 0 : Math.max(0, Math.min(.25, seconds - this.previousTime));
    this.previousTime = seconds;
    this.waveSeconds+=dt*this.tuningUniforms.we_waveSpeed.value;
    this.uniforms.rwTime.value = seconds;
    const target = waterWindEnergy(this.weather, this.environment);
    this.uniforms.rwWind.value += (target - this.uniforms.rwWind.value) * (1 - Math.exp(-dt / 3));
    this.smoothSpeed+=(this.weather.windSpeedMps-this.smoothSpeed)*(1-Math.exp(-dt/3));
    this.uniforms.rwWhitecaps.value=whitecapStrength(this.smoothSpeed);
    const dataset=renderer?.scene.getEngine().getRenderingCanvas()?.dataset??{};
    if(this.mode!=='standard'&&renderer&&!this.failed){
      if(!renderer.scene.getEngine().getCaps().textureHalfFloatRender){this.failed=true;dataset.waterWaves='micro-only: float targets unavailable';return;}
      try{
        if(this.mode==='advanced'||(this.mode==='reference'||this.mode==='summer')){
          this.lab??=createSpectralFjordField(renderer.scene,128,{anisotropicMoments:this.mode==='summer',fusedFft:this.mode==='summer'});
          const options={directionSpread:this.tuningUniforms.we_directionSpread.value,scaleVariation:this.tuningUniforms.we_scaleVariation.value,waveSeed:this.tuningUniforms.we_waveSeed.value};
          const key=JSON.stringify(options);
          if(key!==this.spectrumKey){this.lab.setSpectrum(options);this.spectrumKey=key;}
          this.lab.update(renderer,this.waveSeconds);
          this.uniforms.rwSpectrum.value=this.lab.textures[0];
          this.uniforms.rwSpectrumB.value=this.lab.textures[1];
          dataset.waterWaves=`${this.mode==='summer'?'Summer fjord':this.mode==='reference'?'Photo reference':'Advanced'} · restored Water Lab · 2 × 128² Phillips FFT`;
          return;
        }
        this.simulation??=new WaveSimulation(renderer.scene);
        this.simulationB??=new WaveSimulation(renderer.scene,{...FJORD_SPECTRUM,domainMeters:89},137);
        this.simulation.update(renderer,this.waveSeconds,this.smoothSpeed,this.environment.fetchMeters,(1-this.environment.shelterFactor)*this.environment.localWindEnergy);
        this.simulationB.update(renderer,this.waveSeconds,this.smoothSpeed,this.environment.fetchMeters,(1-this.environment.shelterFactor)*this.environment.localWindEnergy);
        this.uniforms.rwSpectrum.value=this.simulation.output;
        this.uniforms.rwSpectrumB.value=this.simulationB.output;
        dataset.waterWaves='GPU JONSWAP · 2 independent 128² fields · 30 Hz';
      }catch(error){
        this.releaseWaves();this.failed=true;
        dataset.waterWaves='micro-only: FFT failed';console.warn('Water FFT unavailable; retaining PBR micro-surface',error);
      }
    }else if(renderer&&this.mode==='standard')dataset.waterWaves='standard';
  }
  private releaseWaves():void{
    this.spectrumKey='';
    this.lab?.dispose();this.lab=null;
    this.simulation?.dispose();this.simulationB?.dispose();this.simulation=null;this.simulationB=null;
    this.uniforms.rwSpectrum.value=this.empty;this.uniforms.rwSpectrumB.value=this.empty;
  }
  dispose():void{this.material.userData.setSeparatedWaterReflection?.(false);this.releaseWaves();this.empty.dispose();}
}
