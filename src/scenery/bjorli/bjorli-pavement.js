import {floats,GroundMap} from '../airfield/ground.js';
// Retain the CC0 aggregate, but normalise its dark diffuse map around a worn,
// light-grey albedo. The club's daylight Cessna photo is the tonal reference.
export function calibrateBjorliPavement(material,{apron=false,wear=null}={}){
 material.color.set(1,1,1);
 material.userData.sceneryReceiver=true;
 material.userData.bjorliApron=apron;
 if(wear)material.userData.bjorliPavementWear=wear;
 return material;
}

// One repeating paint strip for the existing line rectangles. Fading towards
// both sides lets the actual aggregate show through missing paint.
export function weatherRunwayPaint(geometry,material){
 const {position}=geometry.attributes,uv=floats(position.count*2,2);
 for(let i=0;i<position.count;i++){
  uv.array.set([i%4<2?0:1,position.getZ(i)/7+position.getX(i)*.03],2*i);
 }
 geometry.attributes.uv=uv;
 const w=128,h=1024,pixels=new Uint8Array(w*h*4);
 let seed=832;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let y=0;y<h;y++){
  const fade=.73+.06*Math.sin(y*Math.PI/512)+.035*Math.cos(y*Math.PI/128);
  for(let x=0;x<w;x++){
   const edge=Math.max(0,1-Math.min(x,w-1-x)/12);
   const grain=random(),k=(y*w+x)*4;
   pixels[k]=pixels[k+1]=pixels[k+2]=205+50*grain;
   pixels[k+3]=grain<.055+edge*.44?20:255*(fade-.28*edge)*(.8+.2*random());
  }
 }
 // Flakes come away in small groups, especially near the stripe edges.
 for(let i=0;i<650;i++){
  const cx=random()*w,cy=random()*h,rx=1+random()*5,ry=1+random()*6;
  for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++){
   if(x<0||x>=w||y<0||y>=h)continue;
   if(((x-cx)/rx)**2+((y-cy)/ry)**2<random()+.35)pixels[(y*w+x)*4+3]*=.18;
  }
 }
 const map=new GroundMap(pixels,w,h,{repeatV:true,anisotropy:8});
 material.map=map;material.transparent=true;material.depthWrite=false;material.roughness=.96;
 material.userData.sceneryReceiver=true;
 material.addEventListener('dispose',()=>map.dispose());
}
