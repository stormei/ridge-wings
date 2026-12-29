// Numeric parameters and LUT mapping adapted from @takram/three-atmosphere
// 0.19.1 (Bruneton model). See public/assets/takram-notices.txt.
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {FromHalfFloat} from '@babylonjs/core/Misc/halfFloat.js';

// Radii in metres, scattering and density gradients per kilometre. These
// constants must match the precomputed tables sampled by the WGSL shaders.
export const atmosphere=Object.freeze({
  bottomRadius:6360000,topRadius:6420000,muSMin:-.4999999999999998,
  rayleighScattering:new Vector3(.005802,.013558,.0331),
  mieExtinction:new Vector3(.00444,.00444,.00444),miePhaseFunctionG:.8,
  rayleighDensity:[{expScale:0},{expScale:-.125}],
  mieDensity:[{expScale:0},{expScale:-.833333}],
  solarIrradiance:new Vector3(1.474,1.8504,1.91198),
  sunRadianceToRelativeLuminance:new Vector3(1.2974946163191667,.9238892587295342,.877936935279534),
  skyRadianceToRelativeLuminance:new Vector3(1.5184762243168863,.941739297541823,.8625578365364781)
});

const {bottomRadius:bottom,topRadius:top,solarIrradiance:solar,
  sunRadianceToRelativeLuminance:sunGain,skyRadianceToRelativeLuminance:skyGain}=atmosphere;
const horizon=Math.sqrt(top**2-bottom**2);
// At local zenith only the constant and vertical first-order harmonics
// contribute. Preserve the projection and irradiance weights of the probe.
const zenithGain=(.886227+.511664*Math.sqrt(3))/Math.sqrt(Math.PI);

function texel(t,size){
  return Clamp(.5/size+t*(1-1/size),0,1)*(size-1);
}

// Bilinear RGB from the original RGBA16F storage, without texture wrappers.
function sampleTable(data,width,height,u,v,out){
  const x=texel(u,width),y=texel(v,height),i=Math.floor(x),j=Math.floor(y);
  const dx=x-i,dy=y-j,a=4*(i+j*width),b=i+1<width?4:0,c=j+1<height?4*width:0;
  for(let k=0;k<3;k++){
    const lo=FromHalfFloat(data[a+k]),hi=FromHalfFloat(data[a+c+k]);
    const row0=lo+dx*(FromHalfFloat(data[a+b+k])-lo);
    const row1=hi+dx*(FromHalfFloat(data[a+b+c+k])-hi);
    out[k]=row0+dy*(row1-row0);
  }
}

function sunlight(table,r,mu,out){
  if(r>top){
    const along=r*mu,entry=-along-Math.sqrt(along**2-r**2+top**2);
    if(!(entry>0))return out.fill(1);
    mu=(along+entry)/top;
    r=top;
  }
  const radial=r**2*(mu**2-1);
  if(mu<0&&radial+bottom**2>=0)return out.fill(0);
  const rho=Math.sqrt(Math.max(0,r**2-bottom**2));
  const distance=Math.max(0,Math.sqrt(Math.max(0,radial+top**2))-r*mu);
  const near=top-r;
  sampleTable(table,256,64,(distance-near)/(rho+horizon-near),rho/horizon,out);
}

export function createSkyProbe(data){
  let irradiance=new Uint16Array(data.irradiance),transmission=new Uint16Array(data.transmittance);
  const sky=new Vector3(),direct=new Color3(),rgb=new Float64Array(3);
  return {
    sample(sun,height){
      // The flight frame is east/up/south. Height already includes MSL.
      const r=bottom+Math.max(0,height),mu=sun.y;
      sampleTable(irradiance,64,16,.5*mu+.5,(r-bottom)/(top-bottom),rgb);
      sky.set(rgb[0]*skyGain.x*zenithGain,rgb[1]*skyGain.y*zenithGain,rgb[2]*skyGain.z*zenithGain);
      sunlight(transmission,r,mu,rgb);
      direct.set(rgb[0]*solar.x*sunGain.x,rgb[1]*solar.y*sunGain.y,rgb[2]*solar.z*sunGain.z);
      return {direct,sky};
    },
    dispose(){irradiance=transmission=null;}
  };
}
