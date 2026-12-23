import * as THREE from 'three';
import {buildingHash} from './urban-appearance.js';
import {buildUrbanGeometry} from './urban-building-geometry.js';

// The numeric finishes match the Norwegian building material in Babylon.
// One seed per footprint keeps the paint, roof and joinery stable on reload.
const houses=[0xebe3cd,0xe5dfd0,0xdad6c9,0xb28344,0x913e31,0x68736b,0xb1a795];
const cabins=[0x49372c,0x604437,0x443831,0x76533a,0x583929,0x79372c,0x45423e];
const barns=[0x84291f,0x962e21,0x782820,0x923728,0x682b21,0x724837];
const sheds=[0x665143,0x833429,0x503e34,0x7c6c59,0x833224];
const metal=[0x373737,0x464745,0x515251,0x554e48,0x35373a];
const slate=[0x434647,0x515558,0x484b4a,0x363c3e];
const turf=[0x68623c,0x58583a,0x716943,0x555638];
export const norwegianEnabled=()=>new URLSearchParams(globalThis.location?.search).get('scenery24')!=='0';

export function norwegianStyle(b){
 const seed=buildingHash(b.id),choice=seed%100;
 const cabin=['hut','cabin','chalet'].includes(b.kind);
 const barn=['barn','farm_auxiliary','cowshed','stable'].includes(b.kind);
 const shed=['garage','garages','shed','boathouse','outbuilding'].includes(b.kind);
 const home=['house','detached','residential','farm','semidetached_house','terrace','bungalow'].includes(b.kind);
 const wallType=cabin?2:barn?3:shed?4:home?1:5;
 const palette=cabin?cabins:barn?barns:shed?sheds:home?houses:null;
 const finish=b.roof==='flat'?0:cabin&&choice<32&&!b.roofColour?3:
  home&&choice<23?2:home&&choice<38&&!b.roofColour?4:1;
 const cover=finish===3?turf:finish===2?slate:finish===4?[0x804630,0x904b33,0x734539]:metal;
 return {wallType,finish,wall:palette?.[(seed>>>8)%palette.length],roof:cover[(seed>>>18)%cover.length],
  pitch:(cabin ? .24 : barn ? .31 : home ? .34 : .25)+(seed%7)*.009,
  overhang:cabin ? .48 : home ? .38 : barn ? .34 : .23};
}

export function norwegianMaterial(){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89,color:0xbcb6ad});
 material.userData.norwegian=true;
 return material;
}

export function norwegianGeometry(b,site,h){
 const style=norwegianStyle(b);
 const spec={...b};
 if(!b.colour&&style.wall)spec.colour='#'+style.wall.toString(16).padStart(6,'0');
 if(b.estimated&&style.wallType===2)spec.h=Math.min(3.25,b.h);
 if(b.estimated&&b.kind==='barn')spec.h=Math.max(4.3,b.h);
 const roof=new THREE.Color(style.roof);
 if(b.roofColour&&(/^#[a-f0-9]{6}$/i.test(b.roofColour)||Object.hasOwn(THREE.Color.NAMES,b.roofColour.toLowerCase())))roof.set(b.roofColour);
 return buildUrbanGeometry(spec,site,h,roof,false,style);
}
