import {Material} from '@babylonjs/core/Materials/material.js';
import {attachGround,GroundPart,groundStyle,groundGeometry} from '../scenery/airfield/ground.js';
export function visibleLiftSources(sources,p,lift){
 return sources.filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.z))
  .map(s=>({...s,distance:Math.hypot(s.x-p.x,s.z-p.z)})).filter(s=>s.distance<3500)
  .sort((a,b)=>a.distance-b.distance).slice(0,6)
  .map(s=>({...s,actualLift:lift({x:s.x,y:p.y,z:s.z})}))
  .filter(s=>s.actualLift>.45).slice(0,4);
}
export function createLiftGuide(scene){
 const root=attachGround(scene,new GroundPart());
 root.name='visual-only-lift-guide';root.visible=false;
 function draw(vertices,color,opacity){
  const geometry=groundGeometry(new Float32Array(vertices*3));
  const part=new GroundPart(geometry,groundStyle({unlit:true,transparent:true,color,opacity,side:2,depthWrite:false}));
  root.add(part);
  return part;
 }
 const rings=draw(4*64*6,0x8ae9bc,.32),points=draw(4*24,0xc6ffe0,.48);
 points.fillMode=Material.PointListDrawMode;
 const ringPositions=rings.geometry.attributes.position.array,pointPositions=points.geometry.attributes.position.array;
 function publish(part,count){
  part.visible=count>0;
  const g=part.geometry;
  g.activeIndices=count;
  g.attributes.position.needsUpdate=true;
  g.computeBoundingSphere();
 }
 let next=-Infinity,lastTime=-Infinity,sources=[];
 return {update({time,enabled,p,getSources,lift,height}){
  root.visible=enabled;if(!enabled){next=-Infinity;return;}
  if(time<lastTime)next=-Infinity;lastTime=time;
  if(time>=next){next=time+.8;sources=visibleLiftSources(getSources(),p,lift).map(s=>({...s,sx:s.sourceX??s.x,sz:s.sourceZ??s.z}));let index=0;
   for(const s of sources){const radius=Math.max(55,Math.min(170,s.radius||90));s.floor=height(s.sx,s.sz)+7;
    for(let i=0;i<64;i++)for(const [j,r] of [[i,radius-5],[i+1,radius-5],[i,radius+5],[i,radius+5],[i+1,radius-5],[i+1,radius+5]]){const a=j/64*Math.PI*2,x=s.sx+Math.cos(a)*r,z=s.sz+Math.sin(a)*r;ringPositions.set([x,height(x,z)+7,z],index);index+=3;}}
   publish(rings,index/3);
  }
  let index=0;for(const s of sources){const top=Math.max(s.floor+100,Math.min(p.y+100,s.top??s.base??p.y+100));for(let j=0;j<24;j++){const t=(j/24+time*.055)%1,a=j*2.4+time*.12,r=20+18*Math.sin(j*7);pointPositions.set([s.sx+(s.x-s.sx)*t+Math.cos(a)*r,s.floor+(top-s.floor)*t,s.sz+(s.z-s.sz)*t+Math.sin(a)*r],index);index+=3;}}
  publish(points,index/3);
 },dispose(){root.dispose();}};
}
