import {m74} from '../scenery/bjorli/field-features.js';
import {observerAt,regionWeight} from '../scenery/terrain/flight-geography.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {loadBabylonSky} from '../rendering/babylon/sky.js';
import {dynamicSun,atmosphereProfiles,atmosphereTier,atmosphereBudget} from '../rendering/babylon/atmosphere-profile.js';
import {cloudLightColour,deckExposure,balanceDaylight,mountainSunlight,fieldDaylight} from '../rendering/babylon/daylight-balance.js';
import {createWater} from '../rendering/babylon/water.js';
import {normalizeWaterTuning} from '../scenery/water/WaterTuning.ts';
import {linearSwatch,skyPalette,cloudDaylight} from '../rendering/clouds/sky-colour.js';
import {daylightLightingTrial} from '../rendering/daylight-lighting-trial.js';
import {aircraftWeather} from '../aircraft/aircraft-weather.js';

import {solarDirection} from '../atmosphere/solar-direction.js';

// Heights are metres above the airport. The flight model supplies cloud
// source locations in the same east/up/south frame as the terrain.
export async function createEnvironment(root,renderer,site,camera,{regionalWater,lightingSite,landingDaylight=false,skyShowcase=false,cloudSkylightScale=1.15,onTerrainShadow}={}) {
  const {scene,sun,fill,domElement}=renderer;
  const localBudget=(!!lightingSite||site.icao==='ENLB')&&!skyShowcase;
  const landscape=new URLSearchParams(globalThis.location?.search);
  const terrainShadows=localBudget&&landscape.get('scenery13')!=='0'&&landscape.get('scenery12')!=='0';
  const sky=renderer.sky=await loadBabylonSky(scene,{localBudget,terrainShadows});
  const budget=atmosphereBudget(atmosphereTier,localBudget);
  const water=createWater(root,renderer,regionalWater?.waterSite??site,skyShowcase?null:camera);
  // Preserve local water polygons outside the ENLB atlas.
  const localWater=regionalWater&&site.waterPolygon?createWater(root,renderer,site,camera):null;
  let sunInstant,lastX=Infinity,lastZ=Infinity;
  let regionalGain=1,fieldGain=1;
  const weather={cover:.38,base:1600,depth:1450,midCover:0,highCover:.18,highBase:6500,
    windFrom:260,windKts:12,visibility:95,quality:'cinematic',rendering:'volumetric',realism:.86};
  const sunDirection=new Vector3(),skyLightColor=new Color3();
  // Daylight is also consumed by the AS 33 avionics, flight weather and
  // ballast simulation. Keep it independent of the Babylon light units.
  const sunlight={position:new Vector3(),target:{position:new Vector3()},color:new Color3(),intensity:1};
  const skylight=linearSwatch(0xcce8f8),sunrise=linearSwatch(0xffa15f),midday=linearSwatch(0xfff9ec);
  const canopyTransmissionSize=new Vector2();
  let trial=false,fillScale=1,daylight=1,clearSunIntensity=1,exposure=1,tuning=normalizeWaterTuning(null);
  let glass=[],qualityLevel=3,eye=1;
  function resize(){renderer.getDrawingBufferSize(canopyTransmissionSize);}
  function updateLight() {
    const palette=skyPalette(sunDirection.y,landingDaylight);
    const lighting=daylightLightingTrial(palette,trial?regionalGain:0);
    daylight=palette.daylight;
    const {direct,diffuse}=cloudDaylight(weather.cover,weather.midCover,weather.highCover,weather.depth);
    Color3.LerpToRef(palette.upper,skylight,.55*daylight,skyLightColor);
    Color3.LerpToRef(sunrise,midday,palette.highSun,sunlight.color);
    clearSunIntensity=daylight*(.38+1.52*Math.sqrt(palette.highSun))*lighting.sun;
    sunlight.intensity=clearSunIntensity*direct;
    sun.direction.set(-sunDirection.x,-sunDirection.y,-sunDirection.z);
    fillScale=diffuse*lighting.sky;
    exposure=lighting.exposure*(1.035+.055*(1-palette.highSun))*deckExposure(sunDirection.y,direct);
    if(root.fog)root.fog.color.copyFrom(palette.horizon);
  }
  function setTimeOfDay(localHour,_fill=true,instant=null,location=site){
    const utc=clamp(localHour,0,24)-(site.utcOffsetHours??0);
    const date=instant?new Date(instant):new Date(Date.UTC(2026,6,15)+Math.round(utc*3600000));
    sunInstant=date;
    lastX=lastZ=Infinity;
    sunDirection.copyFrom(solarDirection(date,location.lat,location.lon));
    updateLight();
  }
  function setForegroundGlassObjects(objects=[]){
    for(const pane of glass)delete pane.userData.foregroundGlass;
    glass=objects;
    for(const pane of glass)pane.userData.foregroundGlass=true;
  }
  let lastSources,lastFocus;
  function setSoaringClouds(sources,focus){
    lastSources=sources;
    lastFocus=focus;
    const count=sky.setSoaringClouds(sources,focus,weather.depth,weather.comparison);
    domElement.dataset.soaringClouds=String(count);
    return count;
  }
  // The probe gives relative spectral irradiance. The PBR scene uses a
  // white-balanced sun and a mix of skylight and neutral ground bounce.
  function illuminate({direct,sky:diffuse,directionalSky,skyTint}) {
    const gain=1/Math.max(.01,direct.g*1.22,direct.r);
    sun.diffuse.set(direct.r*gain,direct.g*gain*1.18,direct.b*gain*1.34);
    sun.specular.copyFrom(sun.diffuse);

    const skyPower=diffuse.x*.2126+diffuse.y*.7152+diffuse.z*.0722;
    const k=.25/Math.max(.005,skyPower);
    fill.diffuse.set(.75+k*diffuse.x,.75+k*diffuse.y,.75+k*diffuse.z);
    if(directionalSky){
      fill.direction.set(directionalSky.x,directionalSky.y,directionalSky.z);
      fill.diffuse.r*=skyTint.x;
      fill.diffuse.g*=skyTint.y;
      fill.diffuse.b*=skyTint.z;
    }

    sun.intensity=sunlight.intensity*1.28*Math.min(1.05,direct.r/1.72);
    fill.intensity=(.11+1.34*Math.min(1.08,skyPower/.063))*fillScale;
  }
  function update(position,time,cloudTime=time){
    // 100 m is less than .001 degrees of latitude. Retain a single solar
    // instant across position changes, including replay jumps and resets.
    if(lightingSite&&Math.hypot(position.x-lastX,position.z-lastZ)>=100){
      lastX=position.x;lastZ=position.z;
      const observer=observerAt(site,lastX,lastZ);
      regionalGain=regionWeight(observer,lightingSite,165000,45000);
      fieldGain=regionWeight(observer,lightingSite,10000,10000);
      sunDirection.copyFrom(solarDirection(sunInstant,observer.lat,observer.lon));
      updateLight();
      domElement.dataset.flightLighting=JSON.stringify({...observer,regionalGain,fieldGain,sunY:sunDirection.y});
    }
    sunlight.position.set(position.x+6000*sunDirection.x,position.y+6000*sunDirection.y,position.z+6000*sunDirection.z);
    sunlight.target.position.set(position.x,position.y,position.z);
    const {lighting,direct,diffuse}=sky.update({sunDirection,time:cloudTime,weather,elevation:site.elevationM??0,
      position,altitude:position.y,temporalUpscale:!skyShowcase,skyScale:skyShowcase?cloudSkylightScale:.95});
    illuminate(lighting);
    const meter=atmosphereTier===3?balanceDaylight(sun,fill,sunDirection.y,direct):1;
    renderer.toneMappingExposure=exposure*eye*meter;
    if(dynamicSun&&localBudget)mountainSunlight(sun,fill,sunDirection.y,direct,diffuse,weather.visibility,atmosphereTier===3,sky.forestLight,regionalGain);
    if(m74&&localBudget&&fieldGain>0)fieldDaylight(sun,fill,sunDirection.y,direct,dynamicSun?sky.forestLight:null,fieldGain);
    cloudLightColour(sun,fill,sunDirection.y,direct);
    water.update(position,time,weather,sunDirection,daylight,tuning);
    localWater?.update(position,time,weather,sunDirection,daylight,tuning);
    if(root.fog)root.fog.density=scene.fogDensity;
    onTerrainShadow?.({sun:sunDirection});
  }
  const levels=['low','medium','high','cinematic'];
  function tuneCloudResolution(fps,_now,pressure=0){
    const step=budget.cloudStep(fps);
    if(!fps)return false;
    const ceiling=Math.min(levels.length-1-pressure,levels.indexOf(weather.requestedQuality??'cinematic'));
    qualityLevel=clamp(qualityLevel+step,0,Math.max(0,ceiling));
    weather.quality=levels[qualityLevel];
    domElement.dataset.cloudQuality=weather.quality;
    if(localBudget&&atmosphereTier===3){
      // A cloud step already resets its history. Let the new size settle
      // before adjusting scenery. Do not mask a severe frame-rate drop.
      return fps>=24&&(step<0||fps<32&&qualityLevel>0);
    }
    return fps<32&&qualityLevel>0;
  }
  setTimeOfDay(14);
  resize();
  domElement.dataset.skyEngine='babylon-wgsl';
  domElement.dataset.atmosphereProfile=atmosphereProfiles[atmosphereTier];
  domElement.dataset.cloudEngine='takram';
  domElement.dataset.skyLighting='takram-irradiance';
  domElement.dataset.cloudRenderer='webgpu';
  return {
    sunDirection,sunlight,skyLightColor,get clearSunIntensity(){return clearSunIntensity;},
    get exteriorLight(){return sun.intensity+fill.intensity;},
    ready:Promise.resolve(true),water:water.mesh,createLake:water.createLake,lakeInterior:water.lake,canopyTransmissionSize,
    getAircraftWeather:position=>aircraftWeather({...weather,altitude:position.y,sunHeight:sunDirection.y}),
    setDaylightLightingTrial(value){trial=!!value;updateLight();},
    get cloudSources(){return lastSources;},
    setWeatherFronts:sky.setWeatherFronts,setTimeOfDay,setSoaringClouds,setForegroundGlassObjects,
    setForegroundObject(object){renderer.setForeground(object);camera.layers.mask|=6;},
    setCloudQuality(value){budget.reset();weather.requestedQuality=weather.quality=levels.includes(value)?value:'medium';qualityLevel=levels.indexOf(weather.quality);},
    setCloudRendering(value){weather.rendering=value;},
    get advected(){return weather.advected;},
    setCloudWind(v){weather.cloudWind=v;},
    setCloudComparisonMode(value,advected=false){
      const previous=weather.comparison;
      const refresh=!!weather.advected!==advected||previous!==value&&(previous==='convection'||value==='convection'||
        previous==='moisture'||value==='moisture'||
        previous==='thermal-map'||value==='thermal-map'||previous==='plumes'||value==='plumes');
      weather.comparison=value;weather.advected=advected;
      // Repack the guide even during a paused Explorer inspection.
      if(refresh&&lastSources)setSoaringClouds(lastSources,lastFocus);
    },
    setCloudRealism(value){weather.realism=clamp(value,0,1);},
    setCloudCover(value){weather.cover=clamp(value,0,1);updateLight();},
    setCloudLayer(base,depth,regional=false){weather.base=clamp(base,regional?50-site.elevationM:500,3500);weather.depth=clamp(depth,0,4000);updateLight();},
    setHighCloudLayer(cover,base,mid=weather.midCover){
      weather.highCover=clamp(cover,0,1);weather.highBase=clamp(base,4000,11000);weather.midCover=clamp(mid,0,1);updateLight();
    },
    setVisibility(value){weather.visibility=clamp(value,10,150);},
    setWindDirection(value){weather.windFrom=value;},
    setWindSpeed(value){weather.windKts=value;},
    setWaterRealism(value){water.setMode?.(value);domElement.dataset.waterRenderer=value;},
    setWaterTuning(value){tuning=normalizeWaterTuning(value);},
    setExposureCompensation(value=1){
      eye=clamp(value,.90,1.17);
      renderer.toneMappingExposure=exposure*eye;
    },
    sceneryTargetFps:budget.targetFps,tuneCloudResolution,update,resize,render(){renderer.render(root,camera);},
    dispose(){sky.dispose();localWater?.dispose();water.dispose();},
  };
}
