import {riverBanks} from '../../scenery/bjorli/m16-banks.js';
import {riverProfile} from '../../scenery/bjorli/m16-profile.js';

// Reuse the green WorldCover channel. Red still belongs to the lake
// discard mask. The distance field only tints and textures the exposed
// bank, it never decides which side of an island the water occupies.
export function installRaumaBanks(lake){
 if(!lake?.banks)return;
 const {width,height,data}=lake.texture.image;
 lake.banks=false;
 if(width<2000||height<1200)return;
 for(let k=1;k<data.length;k+=2)data[k]=0;
 for(const {outer,holes} of riverBanks)for(const ring of [outer,...holes]){
  let [x,z]=ring.at(-1);
  for(const [a,b] of ring){
   const dx=a-x,dz=b-z,scale=1/(dx*dx+dz*dz||1);
   if(riverProfile(x,z)||riverProfile(a,b)){
    const x0=Math.max(0,Math.floor((Math.min(x,a)+7980)/8));
    const x1=Math.min(1999,Math.floor((Math.max(x,a)+8020)/8));
    const z0=Math.max(0,Math.floor((Math.min(z,b)+7980)/8));
    const z1=Math.min(1199,Math.floor((Math.max(z,b)+8020)/8));
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
     const u=i*8-7996-x,v=j*8-7996-z;
     const t=Math.max(0,Math.min(1,(u*dx+v*dz)*scale));
     const k=2*(i+j*width)+1;
     data[k]=Math.max(data[k],Math.round(255*(1-Math.hypot(u-t*dx,v-t*dz)/20)));
    }
   }
   x=a;z=b;
  }
 }
 lake.rauma=true;lake.texture.needsUpdate=true;
}

export const raumaBankWGSL=`
 let stoneP=fragmentInputs.vPositionW*.14;
 let stoneX=dpdx(stoneP);
 let stoneY=dpdy(stoneP);
 if(dist<1600. && naturalSurface>.001 && all(ground>vec2f(-8000.)) && all(ground<vec2f(8000.,1600.))){
  let bankUV=(ground+8000.)*.125/vec2f(textureDimensions(lakeMask));
  let proximity=textureSampleLevel(lakeMask,lakeMaskSampler,bankUV,0.).g;
  let steep=smoothstep(.035,.38,1.-abs(normalW.y));
  let rockUV=stoneP.xz+stoneP.y*vec2f(.61,-1.14);
  let seam=groundNoise(rockUV*.96);
  let zone=smoothstep(.61-.12*steep,.96,proximity+.26*(seam-.5))*naturalSurface*(1.-smoothstep(620.,1600.,dist));
  if(zone>.001){
   // Project stone onto all three axes so aerial pixels do not stretch
   // down the newly cut faces of the gorge.
   let faces=normalW*normalW;
   let stone=textureSampleGrad(field_gravel,field_gravelSampler,stoneP.zy,stoneX.zy,stoneY.zy).rgb*faces.x+
    textureSampleGrad(field_gravel,field_gravelSampler,stoneP.xz,stoneX.xz,stoneY.xz).rgb*faces.y+
    textureSampleGrad(field_gravel,field_gravelSampler,stoneP.xy,stoneX.xy,stoneY.xy).rgb*faces.z;
   let crackUV=rockUV*4.6+vec2f(.76,-.34)*seam;
   let grit=groundNoise(crackUV*3.8);
   let crack=groundNoise(crackUV+grit*.32);
   let weathered=abs(fract(stoneP.y*3.1+stoneP.x*.41+seam+crack*.64)-.5);
   let joint=(1.-smoothstep(.012,.115,weathered))*(1.-smoothstep(.1,1.1,footprint));
   let flecks=(grit-.5)*(1.-smoothstep(.2,.9,footprint));
   let moss=smoothstep(.42,.93,seam*.64+crack*.48+.35*flecks);
   let bankMineral=mix(vec3f(.87,.89,.85),vec3f(.45,.56,.24),moss);
   let gravel=mix(vec3f(.142,.129,.096),vec3f(.081,.087,.088),steep);
   let shading=max(.21,.45+.8*crack+.47*flecks-.29*joint);
   let tint=(gravel*.58+stone*.48)*shading*bankMineral;
   surfaceAlbedo=mix(surfaceAlbedo,tint,zone*(.35+.32*steep));
  }
 }
`;
