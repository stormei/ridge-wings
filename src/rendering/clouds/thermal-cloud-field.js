import {writePlumes} from './plume-guide.js';
import * as THREE from 'three';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Quantization is below one depth code at the maximum guide depth.
// Keep trigonometry out of the twice-per-second raster loop.
const wave=Float32Array.from({length:1024},(_,i)=>Math.sin(i*Math.PI/512));
const fold=t=>wave[Math.round(t*(512/Math.PI))&1023];

// Physical source tops and the regional layer use the same airport datum.
// Legacy/tutorial sources without a ceiling retain their artistic development.
export function sourceCloudDepthFraction(source,layerDepth){
 if(!(layerDepth>0))return 0;
 if(Number.isFinite(source.cloudTop)&&Number.isFinite(source.base)){
  return clamp((source.cloudTop-source.base)/layerDepth,0,1);
 }
 return .55+.45*clamp(source.cloudDevelopment??source.cloud??0,0,1);
}

// Builds a tiny world-space density guide for the volumetric cloud shader.
// It does not render clouds itself: Takram's native 3D shape, erosion and
// lighting remain responsible for the final volume.
export function createThermalCloudField({size=192,span=19000,thermalCrowns=false,variedBanks=false,brick=null,weatherOnly=false}={}){
 // Half floats retain smooth development/coverage ratios in thin cloud edges.
 const data=new Uint16Array(size*size*2);
 const texture=new THREE.DataTexture(data,size,size,THREE.RGFormat,THREE.HalfFloatType);
 texture.minFilter=texture.magFilter=THREE.LinearFilter;
 texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;
 texture.generateMipmaps=false;texture.unpackAlignment=1;texture.needsUpdate=true;
 const uniforms={
  thermalCloudTexture:{value:texture},
  thermalCloudBounds:{value:new THREE.Vector4(-span/2,-span/2,1/span,1/span)},
  thermalCloudEnabled:{value:0},
  thermalCloudCoupling:{value:1},
  cloudDiagnosticStage:{value:2},
  cloudLayerCoverage:{value:new THREE.Vector4(.38,.38,.18,0)}
 };
 let centerX=0,centerZ=0,initialized=false;

 function update(sources=[],focus={x:0,z:0},layerDepth=1450,guide=null,plumes=false){
  if(guide){
   // Move by whole texels. Keep the condensation fixed in world space
   // and shift the feathered margin gradually as the glider advances.
   const step=span/size;
   centerX=Math.round(focus.x/step)*step;centerZ=Math.round(focus.z/step)*step;
   initialized=true;
  }else if(!initialized||Math.abs(focus.x-centerX)>span*.18||Math.abs(focus.z-centerZ)>span*.18){
   centerX=Math.round(focus.x/500)*500;centerZ=Math.round(focus.z/500)*500;initialized=true;
  }
  const minX=centerX-span/2,minZ=centerZ-span/2;
  uniforms.thermalCloudBounds.value.set(minX,minZ,1/span,1/span);
  brick?.reset();
  data.fill(0);guide?.fill(0);let visible=0;
  for(const source of sources){
   const amount=clamp(source.cloud??0,0,1);if(amount<.015)continue;
   const depthFraction=sourceCloudDepthFraction(source,layerDepth);if(depthFraction<=0)continue;
   const radius=clamp(source.cloudRadius??source.radius*3.4,280,1500);
   const aspect=clamp(source.cloudAspect??1,1,1.9),angle=source.cloudAngle??0;
   const ca=Math.cos(angle),sa=Math.sin(angle);
   const physical=guide&&Number.isFinite(source.cloudSupply);
   const depth=physical?(source.cloudTop-source.base)/8:0;
   const supply=physical?255*clamp(source.cloudSupply,0,1):0;
   const sx=(source.cloudShear?.x??0)/radius,sz=(source.cloudShear?.z??0)/radius;
   const cx=(source.x-minX)/span*size,cz=(source.z-minZ)/span*size,pr=radius*aspect/span*size;
   if(plumes&&weatherOnly&&guide){
    const margin=pr*2.6+Math.max(Math.abs(sx),Math.abs(sz))*radius*size/span;
    if(cx+margin<0||cz+margin<0||cx-margin>=size||cz-margin>=size)continue;
    writePlumes(guide,size,span,minX,minZ,source,amount,depthFraction,radius,aspect,ca,sa);
    visible++;
    continue;
   }
   const lean=(sx*ca+sz*sa)/aspect,cross=-sx*sa+sz*ca;
   // Two independent, oblique folds fixed to the moving cloud. Shape
   // the upper envelope only, leaving condensate and feed at the base.
   const phase=(source.cloudLobe??0)*Math.PI*2;
   const c=Math.cos(phase),s=Math.sin(phase);
   // Stable source-relative dimensions. A projecting spur can grow to
   // rival the main updraft, or remain a low shelf on a narrow tower.
   const varied=thermalCrowns&&variedBanks&&physical;
   const width=1.08+.63*fold(phase*7);
   const spur=.80+.17*fold(phase*11);
   const offset=.41+.10*fold(phase*5);
   const skew=.30*fold(phase*3);
   if(cx+pr<0||cz+pr<0||cx-pr>=size||cz-pr>=size)continue;
   visible++;
   if(weatherOnly&&guide){
    // Two wind-relative moisture samples per column. The sky interpolates
    // between base and transported crown without imposing a cloud surface.
    // Ridge and training sources have no supply history. Their base
    // moisture is steady and cannot imply fresh growth or dissipation.
    const depthCode=Number.isFinite(source.cloudTop)&&Number.isFinite(source.base)
     ? (source.cloudTop-source.base)/8 : layerDepth*depthFraction/8;
    const dx=sx*radius*size/span,dz=sz*radius*size/span;
    const left=Math.max(0,Math.floor(cx-pr+Math.min(0,dx)));
    const right=Math.min(size-1,Math.ceil(cx+pr+Math.max(0,dx)));
    const bottom=Math.max(0,Math.floor(cz-pr+Math.min(0,dz)));
    const top=Math.min(size-1,Math.ceil(cz+pr+Math.max(0,dz)));
    const moisture=(x,z)=>{
     const u=(x*ca+z*sa)/pr,v=(-x*sa+z*ca)*aspect/pr;
     const edge=Math.max(0,1-u*u-v*v);
     return edge*edge*(3-2*edge);
    };
    for(let z=bottom;z<=top;z++)for(let x=left;x<=right;x++){
     const i=4*(z*size+x),a=x+.5-cx,b=z+.5-cz;
     const base=moisture(a,b),upper=moisture(a-dx,b-dz);
     const g=Math.round(255*amount*base),r=Math.round(255*amount*upper);
     if(Math.max(r,g)<=Math.max(guide[i],guide[i+1]))continue;
     guide[i]=r;guide[i+1]=g;
     guide[i+2]=clamp(Math.round(depthCode),1,255);
     guide[i+3]=physical?Math.round(supply*base):g;
    }
    continue;
   }
   const slot=brick?.next();
   const x0=Math.max(0,Math.floor(cx-pr)),x1=Math.min(size-1,Math.ceil(cx+pr));
   const z0=Math.max(0,Math.floor(cz-pr)),z1=Math.min(size-1,Math.ceil(cz+pr));
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const dx=(x+.5-cx)/pr,dz=(z+.5-cz)/pr;
    const along=dx*ca+dz*sa,across=(-dx*sa+dz*ca)*aspect;
    // Only locate the condensation region here. Repeated three-lobe stamps
    // imposed the same silhouette on unrelated thermals. Takram's world-space
    // weather and 3D shape textures now supply the actual cloud structure.
    const d2=along*along+across*across;if(d2>=1)continue;
    const edge=1-d2;
    // A smooth footprint, not a narrow Gaussian multiplied by another falloff:
    // double falloff shrank each visible cap into an upright pillar.
    const footprint=edge*edge*(3-2*edge),index=(z*size+x)*2;
    const coverage=amount*footprint,encoded=THREE.DataUtils.toHalfFloat(coverage);
    if(encoded<=data[index])continue;
    data[index]=encoded;data[index+1]=THREE.DataUtils.toHalfFloat(depthFraction*coverage);
    // Keep all channels from the same dominant source. Only simulated
    // condensation has a supply history. Ridge and tutorial cues keep R.
    if(guide){
     const k=index*2;
     if(brick){
      brick.owner[index/2]=physical?slot:0;
      guide[k+1]=physical?Math.round(255*coverage):0;
      guide[k+2]=physical?clamp(Math.floor(depth),0,255):0;
      guide[k+3]=Math.round(supply*footprint);
      continue;
     }
     guide[k+1]=physical?Math.round(255*coverage):0;
     // Metres rather than a fraction of the camera's weather column.
     // Taper at the margins so bilinear filtering never extrudes a wall.
     let envelope=0;
     if(physical){
      const u=along-lean*edge,v=across-cross*edge;
      const a=u*c+v*s,b=v*c-u*s;
      const r2=u*u+v*v;
      const major=fold(11*a+4*b+phase),minor=fold(15*b-5*a);
      if(varied){
       // A tapered spine, an offset secondary summit and a lower apron.
       // Vary the valley between them without moving the feed footprint.
       const flank=b-skew*a;
       const spine=1-(.56*a*a+width*flank*flank)*(.46+r2);
       const da=a-offset,db=b+skew;
       const satellite=spur-2.6*da*da-1.9*db*db;
       const apron=.65-.57*r2-.34*a;
       const gap=fold(8*b+major+phase);
       const cuts=Math.min(1,6*r2)*(.145+.125*major+.108*minor+.072*gap);
       envelope=clamp(Math.max(spine,satellite,apron)-cuts,0,1)*Math.max(0,1-r2*r2*r2);
      }else if(thermalCrowns){
       // A broad upwelling with independent scallops. Bend the two
       // ridges into one another so neighbouring lobes split and join.
       // Both terms are bounded by one. Shear moves only the roof.
       const billow=fold(9*a-8*b+minor+phase);
       const rim=Math.max(0,1-r2*r2);
       const relief=.24+.11*major+.08*minor+.05*billow;
       envelope=rim*(1-Math.min(1,4*r2)*relief);
      }else{
       const shoulder=Math.min(1,3*r2);
       envelope=Math.max(0,1-u*u-v*v)*(1-shoulder*(.23+.15*major+.08*minor));
      }
     }
     guide[k+2]=Math.min(255,Math.floor(depth*envelope));
     guide[k+3]=Math.round(supply*footprint);
    }
   }
   if(brick&&physical)brick.stamp(cx,cz,pr/aspect,aspect,ca,sa,lean,cross,source.cloudLobe??0);
  }
  // Ready is distinct from nonempty: a computed blue-thermal field is valid.
  // Setup preview never calls update, and retains regional weather.
  uniforms.thermalCloudEnabled.value=1;texture.needsUpdate=true;
  return visible;
 }
 function inject(source){
  const precision='precision highp float;';
  const hook='  return weather;';
  const signature='WeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel)';
  if(!source.includes(precision)||!source.includes(hook))throw Error('Thermal cloud shader anchor changed');
  if(!source.includes(signature))throw Error('Thermal cloud weather signature changed');
  const heightRemap='weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);';
  if(!source.includes(heightRemap))throw Error('Cloud height remap anchor changed');
  source=source.replace(heightRemap,`vec4 layerDepth=maxLayerHeights-minLayerHeights;
  weather.heightFraction=clamp((vec4(height)-minLayerHeights)/max(layerDepth,vec4(0.001)),0.0,1.0);`);
  const coverageHook='vec4 factor = 1.0 - coverage * heightScale;';
  if(!source.includes(coverageHook))throw Error('Cloud coverage anchor changed');
  source=source.replace(coverageHook,'vec4 factor = 1.0 - cloudLayerCoverage * heightScale;');
  source=source.replace(hook,`// Never let a disabled layer or samples outside its shell contribute.
  weather.density*=step(vec4(0.001),layerDepth)
    *step(minLayerHeights,vec4(height))*step(vec4(height),maxLayerHeights);
`+hook);
  source=source.replace(signature,'WeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel, const vec3 position)')
   .replaceAll('sampleWeather(uv, height, mipLevel)','sampleWeather(uv, height, mipLevel, position)');
  // Native procedural weather puts taller cumulus in green and explicitly
  // subtracts it from red. Use both for our single physical cumulus layer.
  // Merge BEFORE shadow masking so view and shadow see the same weather.
  const maskHook='  #ifdef SHADOW\n  localWeather *= shadowLayerMask;';
  if(!source.includes(maskHook))throw Error('Cloud shadow mask anchor changed');
  source=source.replace(maskHook,'  localWeather.x=max(localWeather.x,localWeather.y);\n'+maskHook);
  const heightHook='vec4 heightScale = shapeAlteringFunction(weather.heightFraction, shapeAlteringBiases);';
  if(!source.includes(heightHook))throw Error('Cloud height profile anchor changed');
  source=source.replace(heightHook,`
  // Use physical condensation locally once the simulation has supplied data.
  // Preview and distant/unmodelled regions retain native regional weather.
  vec2 thermalUv=(position.xz-thermalCloudBounds.xy)*thermalCloudBounds.zw;
  float thermalInside=step(0.0,thermalUv.x)*step(thermalUv.x,1.0)
    *step(0.0,thermalUv.y)*step(thermalUv.y,1.0);
  vec2 thermalGuide=texture(thermalCloudTexture,thermalUv).rg
    *thermalInside*thermalCloudEnabled;
  vec2 thermalEdge=smoothstep(vec2(0.0),vec2(0.16),thermalUv)
    *(vec2(1.0)-smoothstep(vec2(0.84),vec2(1.0),thermalUv));
  thermalGuide*=thermalEdge.x*thermalEdge.y;
  float formationWeight=step(1.5,cloudDiagnosticStage)*thermalCloudEnabled*thermalCloudCoupling*thermalInside*thermalEdge.x*thermalEdge.y;
  // Native 3D noise still sculpts these bodies. Do not multiply two sparse
  // occurrence masks: that previously erased nearly every physical cloud.
  float formedWeather=sqrt(max(0.0,thermalGuide.r))*(0.55+0.45*localWeather.x);
  #ifdef SHADOW
  formedWeather*=shadowLayerMask.x;
  #endif
  localWeather.x=mix(localWeather.x,formedWeather,formationWeight);
  // Green encodes coverage-weighted physical depth, capped by the regional
  // inversion/layer. Use the same top in visible and shadow sampling, leaving
  // Takram's native profile and erosion intact. Epsilon only avoids division
  // by zero; zero-depth sources are omitted by the CPU, not inflated.
  float depthFraction=clamp(thermalGuide.g/max(thermalGuide.r,0.0001),0.0,1.0);
  float developedDepth=max(0.0001,mix(1.0,depthFraction,formationWeight));
  weather.heightFraction.x=clamp(weather.heightFraction.x/developedDepth,0.0,1.0);
  `+heightHook);
  // A thermal footprint locates condensation; it must not become an opaque
  // extrusion. Reuse Takram's already sampled 3D shape, after fine erosion
  // (which otherwise doubles and saturates the broad density variation).
  // Both camera and shadow shaders receive this identical low-layer envelope.
  const densityHook='  // Apply the density profiles.';
  if(!source.includes(densityHook))throw Error('Cloud density profile anchor changed');
  source=source.replace(densityHook,`
  float lowCloudEnvelope=smoothstep(0.0,0.10,weather.heightFraction.x)
    *(1.0-smoothstep(0.55,1.0,weather.heightFraction.x));
  float lowCloudBody=smoothstep(0.12,0.82,shape);
  if(cloudDiagnosticStage>1.5) density.x*=lowCloudEnvelope*mix(1.0,lowCloudBody,clamp(shapeAmounts.x,0.0,1.0));
`+densityHook);
  return source.replace(precision,precision+`
uniform sampler2D thermalCloudTexture;
uniform vec4 thermalCloudBounds;
uniform float thermalCloudEnabled;
uniform float thermalCloudCoupling;
uniform float cloudDiagnosticStage;
uniform vec4 cloudLayerCoverage;`);
 }
 function injectPlacement(source){
  // Bias regional coverage, not the native weather texture or finished volume.
  // Multiplying weather by a compact thermal stamp carved vertical boundaries
  // through both native layers. Keep the full native 3D signal, with a bounded,
  // spatially averaged coverage preference instead of a footprint cutoff.
  const signature='WeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel)';
  if(!source.includes(signature)||!source.includes('  return weather;'))throw Error('Native placement anchor changed');
  source=source.replace(signature,'WeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel, const vec3 position)')
   .replaceAll('sampleWeather(uv, height, mipLevel)','sampleWeather(uv, height, mipLevel, position)');
  const placementHook='vec4 factor = 1.0 - coverage * heightScale;';
  if(!source.includes(placementHook))throw Error('Native placement coverage anchor changed');
  source=source.replace(placementHook,`
  vec2 guideUv=(position.xz-thermalCloudBounds.xy)*thermalCloudBounds.zw;
  vec2 edge=smoothstep(vec2(0.0),vec2(0.16),guideUv)
    *(vec2(1.0)-smoothstep(vec2(0.84),vec2(1.0),guideUv));
  float weight=clamp(thermalCloudEnabled*thermalCloudCoupling,0.0,1.0)*edge.x*edge.y;
  // Fixed world-space averaging: stable with camera angle and distance. The
  // low resolution guide is already bilinear; never threshold it into stamps.
  vec2 guideStep=thermalCloudBounds.zw*900.0;
  float activity=texture(thermalCloudTexture,guideUv).r*0.4
    +texture(thermalCloudTexture,guideUv+vec2(guideStep.x,0.0)).r*0.15
    +texture(thermalCloudTexture,guideUv-vec2(guideStep.x,0.0)).r*0.15
    +texture(thermalCloudTexture,guideUv+vec2(0.0,guideStep.y)).r*0.15
    +texture(thermalCloudTexture,guideUv-vec2(0.0,guideStep.y)).r*0.15;
  vec4 regionalCoverage=vec4(coverage);
  // At diagnostic coverage .4, stay between .34 and .46: a regional bias,
  // not an extrusion or a guarantee that a visible cloud contains lift.
  regionalCoverage.xy*=mix(1.0,0.85+0.30*clamp(activity,0.0,1.0),weight);
  vec4 factor = 1.0 - regionalCoverage * heightScale;
`);
  return source.replace('precision highp float;',`precision highp float;
uniform sampler2D thermalCloudTexture;
uniform vec4 thermalCloudBounds;
uniform float thermalCloudEnabled;
uniform float thermalCloudCoupling;`);
 }
 function injectSoaring(source){
  // Reuse the native coverage hook, never the legacy extruded thermal volume.
  // Sources contain delayed condensation, advection and decay from the physics.
  // Keep the 900 m regional sampling of the reference bias. Compact, strong
  // coverage changes cut the native weather into rounded thermal footprints.
  // A bounded +/-10% preference keeps this a cue, not a cloud/lift guarantee.
  return injectPlacement(source)
   .replace('uniform float thermalCloudCoupling;', 'uniform float thermalCloudCoupling;\nuniform vec4 cloudLayerCoverage;')
   .replace('vec4 regionalCoverage=vec4(coverage);','vec4 regionalCoverage=cloudLayerCoverage;')
   .replace('0.85+0.30*clamp(activity,0.0,1.0)','0.90+0.20*clamp(activity,0.0,1.0)')
   .replace('vec4 factor = 1.0 - regionalCoverage * heightScale;', 'regionalCoverage=clamp(regionalCoverage,vec4(0.0),vec4(1.0));\n  vec4 factor = 1.0 - regionalCoverage * heightScale;')
   .replace('weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);','weather.heightFraction = clamp((vec4(height)-minLayerHeights)/max(maxLayerHeights-minLayerHeights,vec4(0.001)),0.0,1.0);');
 }
 return {texture,uniforms,update,inject,injectPlacement,injectSoaring,dispose:()=>texture.dispose()};
}
