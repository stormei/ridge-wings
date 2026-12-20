import {scenery17} from '../../scenery/water/scenery17.js';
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

// Use the same distorted stone cells for exposed and submerged gravel.
// A bounded centre offset and radius keep each cobble inside its cell.
// Only retain relief below the cell footprint to avoid distant sparkle.
export const cobblesWGSL=`
 let bedGrid=mat2x2f(.83,.56,-.56,.83)*bedXZ*vec2f(1.78,2.41);
 let warp=sin(bedXZ.yx*2.81+sin(bedXZ*1.49))*.17;
 let cell=floor(bedGrid+warp);
 let randomPair=fract(cell*vec2f(.1031,.11369));
 let salt=randomPair+dot(randomPair,randomPair.yx+vec2f(19.19,23.47));
 let seed=fract(salt*salt.yx*(salt+salt.yx*.41));
 let localStone=fract(bedGrid+warp)-.5+(seed-.5)*.18;
 let radiusStone=.24+.165*seed.x;
 let dome=1.-smoothstep(.03,radiusStone,length(localStone));
 let tone=.76+.46*seed.y+dot(localStone,vec2f(-.48,.73));
 let cobbles=mix(1.,mix(.58,1.37*tone,dome),stoneDetail);
`;

export const bankFragment=integrated=>`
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
   ${integrated?`
   let bedXZ=ground;
   let stoneDetail=(1.-steep)*(1.-smoothstep(.048,.24,footprint));
   ${cobblesWGSL}
   // The green mask stores unsigned proximity over twenty metres.
   // Modulate a damp mineral band without changing coverage or lake holes.
   let stain=proximity+.11*(crack-.5)+.09*flecks;
   let damp=smoothstep(.73,.96,stain);
   let mineral=mix(tint,vec3f(.136,.125,.097)*shading,.34*damp);
   let washed=mineral*cobbles*mix(vec3f(1.),vec3f(.49,.55,.62),damp);
   surfaceAlbedo=mix(surfaceAlbedo,washed,zone*(.47+.22*steep+.27*damp));
   `:'surfaceAlbedo=mix(surfaceAlbedo,tint,zone*(.35+.32*steep));'}
  }
 }
`;

export const raumaBankWGSL=bankFragment(scenery17());
