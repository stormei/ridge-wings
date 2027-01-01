import {bankMaterialWGSL,bankNormalWGSL} from './te3-ground.js';
import {materialExtent} from '../../scenery/bjorli/te3-trial.js';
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
// Scatter centres around the four closest lattice corners. A maximum
// radius of .55 plus a .36 offset fits within this neighbourhood.
// Keep the strongest relief where stones overlap, fading to fine silt.
export const cobblesWGSL=`
 var cobbles=1.;
 if(stoneDetail>.001){
  let warp=sin(bedXZ.yx*2.81+sin(bedXZ*1.49))*.26;
  let bedGrid=mat2x2f(.83,.56,-.56,.83)*bedXZ*vec2f(2.15,2.93)+warp;
  let site=floor(bedGrid);
  var heightStone=0.;
  var toneStone=.8;
  for(var k=0;k<4;k++){
   let corner=vec2f(f32(k%2),f32(k/2));
   let randomPair=fract((site+corner)*vec2f(.1031,.11369));
   let salt=randomPair+dot(randomPair,randomPair.yx+vec2f(19.19,23.47));
   let seed=fract(salt*salt.yx*(salt+salt.yx*.41));
   let localStone=fract(bedGrid)-corner+(seed-.5)*.72;
   let sizeStone=fract(dot(seed,vec2f(7.13,4.72)));
   let radiusStone=.19+.36*sizeStone;
   let dome=1.-smoothstep(.028,radiusStone,length(localStone));
   if(dome>heightStone){
    heightStone=dome;
    toneStone=.88+.68*seed.y+dot(localStone,vec2f(-.63,.91));
   }
  }
  cobbles=mix(1.,mix(.78,1.28*toneStone,heightStone),stoneDetail);
 }
`;

export const bankFragment=(integrated,sculpt=false,materials=false)=>`
 ${materials&&integrated&&sculpt?'var bedDisplacement=0.;':''}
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
   ${sculpt?`
   // Keep a single triplanar read. A broad continuous warp breaks the
   // repeated rows on the cut faces, with a small mip bias for stretch.
   let bankWeight=smoothstep(0.,35.,${materials?materialExtent:500}.-max(abs(ground.x),abs(ground.y)));
   let outwash=groundNoise(ground*.071+vec2f(3.41,1.26));
   let scanWarp=bankWeight*(vec3f(.24,.09,-.19)*(seam-.5)+vec3f(-.23,.34,.11)*(outwash-.5));
   let scanP=stoneP+scanWarp;
   let scanX=stoneX*(1.+.17*bankWeight);
   let scanY=stoneY*(1.+.17*bankWeight);`:
   'let scanP=stoneP; let scanX=stoneX; let scanY=stoneY;'}
   let stone=textureSampleGrad(field_gravel,field_gravelSampler,scanP.zy,scanX.zy,scanY.zy).rgb*faces.x+
    textureSampleGrad(field_gravel,field_gravelSampler,scanP.xz,scanX.xz,scanY.xz).rgb*faces.y+
    textureSampleGrad(field_gravel,field_gravelSampler,scanP.xy,scanX.xy,scanY.xy).rgb*faces.z;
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
   let stoneDetail=(1.-steep)*(1.-smoothstep(.048,.24,footprint))${materials&&sculpt?'*(1.-select(0.,bankWeight,enlbAtlas && uniforms.airfieldPhoto<.5))':''};
   ${cobblesWGSL}
   // The green mask stores unsigned proximity over twenty metres.
   // Modulate a damp mineral band without changing coverage or lake holes.
   let stain=proximity+.11*(crack-.5)+.09*flecks;
   let damp=smoothstep(.73,.96,stain);
   let mineral=mix(tint,vec3f(.136,.125,.097)*shading,.34*damp);
   let washed=mineral*cobbles*mix(vec3f(1.),vec3f(.49,.55,.62),damp);
   ${sculpt?`
   // Accumulated fines fill the gaps between gravel lobes. Steep cuts
   // expose soil between mossy patches, without stamping loose stones
   // on vertical faces. Share the existing optical cobbles at the toe.
   let fineSediment=smoothstep(.31,.74,outwash+.42*(crack-.5)+.24*flecks);
   let sand=mix(vec3f(.174,.137,.092),vec3f(.212,.202,.181),seam);
   let bankSoil=mix(sand,vec3f(.117,.085,.051),steep*.83)*(1.+.48*flecks);
   let chips=mix(bankSoil,stone*.52,.88-.56*fineSediment);
   let exposed=chips*(.70+.59*crack+.32*flecks-.17*joint);
   let colonised=exposed*mix(vec3f(1.),vec3f(.49,.64,.25),moss*(1.-.83*damp));
   let graded=colonised*mix(1.,cobbles,1.-.75*fineSediment)*mix(vec3f(1.),vec3f(.53,.59,.64),damp);
   let gritCover=clamp(.63+.29*steep+.13*damp+.46*(crack-.5),.24,.96);
   let oldSurface=mix(surfaceAlbedo,washed,zone*(.47+.22*steep+.27*damp));
   surfaceAlbedo=mix(oldSurface,mix(surfaceAlbedo,graded,zone*gritCover),bankWeight);
   ${materials?bankMaterialWGSL:''}`:
   'surfaceAlbedo=mix(surfaceAlbedo,washed,zone*(.47+.22*steep+.27*damp));'}
   `:'surfaceAlbedo=mix(surfaceAlbedo,tint,zone*(.35+.32*steep));'}
  }
 }
 ${materials&&integrated&&sculpt?bankNormalWGSL:''}
`;

export const raumaBankWGSL=bankFragment(scenery17());
export const materialBankWGSL=bankFragment(scenery17(),true,true);
export const sculptedBankWGSL=bankFragment(scenery17(),true);
