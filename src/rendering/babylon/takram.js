// Takram three-geospatial, MIT. See public/assets/takram-notices.txt.
// Only the CPU light and layer models are used. All GPU resources belong to Babylon.
import {AtmosphereParameters, SkyLightProbe, getSunLightColor} from '@takram/three-atmosphere';
import {CloudLayers} from '@takram/three-clouds';
import {Color, DataUtils, DataTexture, HalfFloatType, RGBAFormat, Vector3} from 'three';
import {applyConditionCloudLayers} from '../clouds/condition-clouds.js';

// Literal URLs allow Vite to fingerprint the installed packages' tables and
// volumes for production. No network connection to a shader CDN is needed.
const files={
  noise:new URL('../../../public/assets/stbn.bin',import.meta.url),
  irradiance:new URL('../../../node_modules/@takram/three-atmosphere/assets/irradiance.bin',import.meta.url),
  transmittance:new URL('../../../node_modules/@takram/three-atmosphere/assets/transmittance.bin',import.meta.url),
  scattering:new URL('../../../node_modules/@takram/three-atmosphere/assets/scattering.bin',import.meta.url),
  shape:new URL('./fields/shape.bin',import.meta.url),
  detail:new URL('./fields/detail.bin',import.meta.url),
  weather:new URL('./fields/weather.bin',import.meta.url),
  turbulence:new URL('./fields/turbulence.bin',import.meta.url)
};

async function read(url){
  const response=await fetch(url);
  if(!response.ok)throw Error('Takram asset unavailable '+url.pathname);
  return response.arrayBuffer();
}

export async function loadTakramAssets(load=read){
  const data=Object.fromEntries(await Promise.all(Object.entries(files).map(async ([key,url])=>[key,await load(url)])));
  for(const [key,size] of Object.entries({noise:128*128*64,irradiance:64*16*8,transmittance:256*64*8,
    scattering:256*128*32*8,weather:512*512*4,turbulence:128*128*4,shape:128**3,detail:32**3})){
    if(data[key].byteLength!==size)throw Error('Unexpected Takram texture size for '+key);
  }
  for(const [name,size] of [['weather',512],['turbulence',128]]){
    data[name]={width:size,height:size,data:new Uint8Array(data[name])};
  }
  return data;
}

export const atmosphere=AtmosphereParameters.DEFAULT;

export function createSkyProbe(data){
  const table=(buffer,w,h)=>new DataTexture(new Uint16Array(buffer),w,h,RGBAFormat,HalfFloatType);
  const irradiance=table(data.irradiance,64,16);
  const transmission=table(data.transmittance,256,64);
  const probe=new SkyLightProbe({irradianceTexture:irradiance,correctAltitude:false});
  const direct=new Color(),sky=new Vector3(),up=new Vector3(0,1,0);
  // The simulation already supplies physical MSL altitude. Place the probe
  // on the +Y axis of the lookup sphere without a second ellipsoid correction.
  function sample(sun,height){
    probe.position.set(0,atmosphere.bottomRadius+Math.max(0,height),0);
    probe.sunDirection.copy(sun);
    probe.update();
    probe.sh.getIrradianceAt(up,sky);
    getSunLightColor(transmission,probe.position,probe.sunDirection,direct,{correctAltitude:false});
    return {direct,sky};
  }
  return {sample,dispose(){irradiance.dispose();transmission.dispose();}};
}

export function createCloudProfile(){
  const effect={cloudLayers:CloudLayers.DEFAULT.clone()};
  return ({base,depth,highBase,highCover,midCover})=>{
    applyConditionCloudLayers(effect,CloudLayers.DEFAULT,{elevation:0,base,depth,highBase,
      highCoverage:highCover,midCoverage:midCover});
    return effect.cloudLayers;
  };
}

// The source field changes twice a second. Compute the soaring mode's
// regional 900 m convolution here once for both shadow and camera rays.
export function smoothActivity(source,width,height,spanM,target,stride=1){
  const step=Math.max(1,Math.round(900*width/spanM));
  const at=i=>DataUtils.fromHalfFloat(source[i*2]);
  for(let y=0;y<height;y++){
    const up=Math.max(0,y-step)*width,down=Math.min(height-1,y+step)*width;
    for(let x=0;x<width;x++){
      const i=y*width+x;
      const sides=at(i-Math.min(x,step))+at(i+Math.min(width-x-1,step));
      target[i*stride]=Math.round(255*(.4*at(i)+.15*(sides+at(up+x)+at(down+x))));
    }
  }
}
