import * as THREE from 'three';
import {SHOWCASE_MUSIC_DURATION} from '../audio/showcase-music.js';

// Product reel: actual live-rendered features, not promises of training fidelity.
export const DISCOVER_SHOTS=Object.freeze([
 {start:0,end:14,index:0,title:'Your sky. Your adventure.',detail:'EIVIND STORMYR · AI-ASSISTED DEVELOPMENT PORTFOLIO'},
 {start:14,end:32,index:4,title:'Feel the flight.',detail:'Arcus & AS33 · shared rising air',camera:'portrait'},
 {start:32,end:50,index:9,title:'Follow the mountains.',detail:'Explore real-world terrain'},
 {start:50,end:74,index:2,title:'Discover the fjords.',detail:'Molde, Norway · animated water and reflections',camera:'panorama'},
 {start:74,end:88,index:10,title:'Closer to the landscape.',detail:'A terrain-clearance-checked flyby'},
 {start:88,end:106,index:7,title:'A sky with depth.',detail:'Volumetric clouds · atmospheric lighting'},
 {start:106,end:132,index:2,title:'Look a little closer.',detail:'Water, shorelines and moving vessels',camera:'overhead'},
 {start:132,end:174,index:11,title:'Electric flight. Pure soaring.',detail:'AS33 Me · deploy, start and fly under electric power'},
 {start:174,end:SHOWCASE_MUSIC_DURATION,index:3,title:'RidgeWings',detail:'AI-assisted coding · Blender · a working flight simulator.'}
]);
export function discoverChapter(seconds,total=SHOWCASE_MUSIC_DURATION){
 const scale=total/SHOWCASE_MUSIC_DURATION,t=Math.max(0,Math.min(seconds,total-.0001));
 const shot=DISCOVER_SHOTS.find(s=>t<s.end*scale)??DISCOVER_SHOTS.at(-1);
 const local=t-shot.start*scale,duration=(shot.end-shot.start)*scale;
 return {...shot,local,duration,action:true,discover:true,
  fade:1-Math.min(1,local/.65,(duration-local)/.65)};
}
export function discoverCaptionOpacity(local,duration){
 return THREE.MathUtils.smoothstep(local,.8,2)*(1-THREE.MathUtils.smoothstep(local,Math.min(8,duration-3),Math.min(10,duration-1)));
}
export function frameDiscover(chapter,camera,hero){
 if(!hero||!chapter.camera)return;
 const u=THREE.MathUtils.smoothstep(chapter.local/chapter.duration,0,1);
 const h=hero.userData.showcaseHeading??0;
 const forward=new THREE.Vector3(Math.sin(h),0,-Math.cos(h)),right=new THREE.Vector3(Math.cos(h),0,Math.sin(h));
 const [side,behind,height]=chapter.camera==='portrait'?[16+4*u,4+5*u,3+4*u]:chapter.camera==='overhead'?[34+20*u,24+16*u,55+40*u]:[-35-20*u,18+15*u,12+18*u];
 camera.position.copy(hero.position).addScaledVector(right,side).addScaledVector(forward,-behind);camera.position.y+=height;
 camera.up.set(0,1,0);camera.lookAt(hero.position);
}
