import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

export const creditChapterIndex=scene=>scene===3?0:scene===2?1:5;
export const creditHeadingOffset=scene=>scene===3?12*Math.PI/180:0;
export function creditScrollOffset(time,duration,viewportHeight,contentHeight){
 const progress=Clamp((time-2)/Math.max(1,duration-10),0,1);
 return viewportHeight-(viewportHeight+contentHeight)*progress;
}
export function frameRidgeCredits(camera,position){
 // Keep the aircraft in the lower-right third, independent of viewport width.
 camera.position.y+=5;
 const distance=Vector3.Distance(camera.position,position);
 const right=new Vector3(1,0,0).applyRotationQuaternion(camera.quaternion);
 const target=position.clone().add(right.scale(-distance*.18*camera.aspect));
 target.y+=distance*.10;
 camera.lookAt(target);
}
export function creditShot(scene,time,duration){
 // Stretch the third showcase shot across the credits without extending its
 // aircraft route beyond the terrain-cleared ridge corridor.
 const shotDuration=scene===2?30:duration;
 return {index:creditChapterIndex(scene),local:scene===2?time/duration*shotDuration:time,duration:shotDuration,fade:0};
}

export const CREDIT_GROUPS=[
 ['Created by','Eivind Stormyr · Stormdata','An independent project from Romsdal, Norway.\nridgewings.com · stormdata.no'],
 ['Aircraft & flight dynamics','FlightGear community · Benedikt Wolf\nJSBSim · @0x62/jsbsim-wasm','LS8 aircraft, flight simulation and WebAssembly integration.'],
 ['World & scenery','Kartverket · Mapzen · ESA WorldCover 2021\nEsri · Maxar · Earthstar Geographics\nGIS User Community · © OpenStreetMap contributors','Kilde: NIBIO SR16 (NLOD 1.0), adapted by RidgeWings.'],
 ['Sky & rendering','Babylon.js · WebGPU · Takram','Takram three-geospatial by Shota Matsuda and atmospheric scattering by Eric Bruneton.'],
 ['Sound & contributors','Freesound contributors · Kenney\nThe flight simulation and graphics communities','Individual creators retain their respective rights.'],
 ['Music','Clear Skies — Scott Buckley\nThe Man from Hyde Park — Amarent','Scott Buckley · www.scottbuckley.com.au\nCC BY 4.0 · creativecommons.org/licenses/by/4.0/\nAmarent · Ambient Mix · closing credits'],
];
export const CLOUD_CREDIT_GROUPS=[
 ['Flight dynamics','JSBSim advances the Arcus flight model 120 times a second. The cockpit follows the attitude calculated at each step.','JSBSim · WebAssembly'],
 ['Volumetric cumulus','The renderer samples cloud density along each sightline. Sunlight and scattered skylight give the cloud edges and shaded bases their shape.','Takram · Three.js'],
 ['Total-energy variometer','The variometer combines changes in altitude and airspeed. Pulling up trades speed for height, so the instrument can distinguish that exchange from lift.','Arcus S · live instruments'],
 ['Terrain reconstruction','Kartverket elevation data shapes the valley. RidgeWings adapts forest estimates from SR16 to place spruce, pine and broadleaf stands.','Kilde: NIBIO (NLOD 1.0) · ESA WorldCover 2021 · © OpenStreetMap contributors'],
 ['Gust response','Small changes in vertical wind load the wings. The cockpit view responds to the resulting load factor and roll rate.','Arcus S · cockpit camera'],
 ['Behind the flight','Eivind Stormyr created RidgeWings in Romsdal, Norway.','Stormdata · ridgewings.com'],
 ['Soundtrack','“The Flight” by Orchestronika','Music courtesy of Free To Use · freetouse.com'],
];
export function creditFrame(time,duration,count=CREDIT_GROUPS.length,maxHold=Infinity){
 const start=4,end=Math.max(start+1,duration-14),slot=(end-start)/count;
 const index=Math.floor((time-start)/slot),local=time-start-index*slot;
 const smooth=x=>{const u=Clamp(x,0,1);return u*u*(3-2*u);};
 return {local,slot,index:index>=0&&index<count?index:-1,
  opacity:index>=0&&index<count?Math.min(smooth(local/2),smooth((Math.min(slot,maxHold)-local)/2)):0,
  finalOpacity:smooth((time-(duration-6))/2)};
}
export function creditFlightPose(route,time){
 const forward=new Vector3(Math.sin(route.heading),0,-Math.cos(route.heading));
 const right=new Vector3(Math.cos(route.heading),0,Math.sin(route.heading));
 const position=new Vector3(route.x,route.altitude,route.z).add(forward.scale(-250+Math.min(time,130)*(route.speed||12)));
 const camera=position.clone().add(forward.scale(-45)).add(right.scale(16+3*Math.sin(time/50)));camera.y+=10;
 const target=position.clone().add(right.scale(-14));target.y+=4;
 return {position,camera,target,heading:route.heading,bank:.025*Math.sin(time/17)};
}
export const lesjaValleyHeading=110*Math.PI/180;
export function bjorliCreditRoute(heightAt,origin){
 const route={x:(8.245278-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180),z:(origin.lat-62.235)*111320,heading:lesjaValleyHeading,altitude:1700,speed:27};
 // Begin farther along the valley at the bank's existing opening.
 // This changes the flight corridor only, never the cloud density field.
 route.x+=1500*Math.sin(route.heading)+250*Math.cos(route.heading);
 route.z-=1500*Math.cos(route.heading)-250*Math.sin(route.heading);
 // Hold a fixed, terrain-cleared altitude along the eastbound Lesja corridor.
 for(let d=-350;d<=3600;d+=100)for(const side of [-100,0,100]){
  const x=route.x+Math.sin(route.heading)*d+Math.cos(route.heading)*side;
  const z=route.z-Math.cos(route.heading)*d+Math.sin(route.heading)*side;
  route.altitude=Math.max(route.altitude,heightAt(x,z)+450);
 }
 return route;
}
// A straight, cloud-base cruise; altitude gain represents the presentation's
// lift band, not a replacement for the live simulator's flight dynamics.
export function creditCloudPose(route,time){
 const shot=creditFlightPose(route,time);
 const gain=35*(1-Math.exp(-Math.max(0,time)/55));
 shot.position.y=route.altitude+gain;
 // Near-level chase: open sky behind the titles, valley in the lower frame.
 shot.camera.y=shot.position.y+3;
 shot.target.y=shot.position.y+6;
 shot.bank=.012*Math.sin(time/21);
 return shot;
}
export function creditEnding(time,duration,hold=0){
 const sinceTitle=Math.max(0,time-(duration-6))+hold;
 return {buttonVisible:sinceTitle>=5,restart:sinceTitle>=35};
}
