import * as THREE from 'three';
import facadeColours from './molde/molde-facade-colours.json' with {type:'json'};
const valid=c=>typeof c==='string'&&(/^#[0-9a-f]{6}$/i.test(c)||Object.hasOwn(THREE.Color.NAMES,c.toLowerCase()));
export function buildingHash(id){let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return (h^(h>>>16))>>>0;}
// Inference, not a per-address survey. Explicit OSM appearance always wins.
export function urbanAppearance(b){
 const hash=buildingHash(b.id),pick=hash%100,kind=b.kind|| (b.home?'house':'commercial');
 const utility=['garage','garages','shed','boathouse','barn','farm_auxiliary'].includes(kind);
 const industry=['industrial','warehouse','hangar','retail','commercial','service'].includes(kind);
 const apartment=['apartments','dormitory','hotel'].includes(kind);
 const white=[0xe0ded5,0xd4d5d1,0xe3dfd3,0xc9ccca],muted=[0xb8b7ad,0xa6afa9,0xcbbd9d,0x8e9da4];
 const palette=industry?[0xa8adb0,0xc3c5c0,0x8c969b,0xd0cfc5]:apartment?[0xcac8be,0xd7d5cc,0xb6b9b8,0xb8afa2]:pick<62?white:pick<86?muted:[0x965b4f,0xac7560,0xc4b47c,0x756e63];
 const wallColour=b.colour??facadeColours[b.id]?.wall;
 let wall=new THREE.Color(valid(wallColour)?wallColour:palette[(hash>>>9)%palette.length]);
 if(!valid(wallColour)&&b.wallMaterial==='brick')wall.setHex(0x9b7160);
 const floors=b.levels??(utility?1:apartment?Math.max(2,Math.round(b.h/3)):industry?Math.max(1,Math.round(b.h/4.5)):Math.max(1,Math.round(b.h/3)));
 return {wall,utility,industry,apartment,floors,spacing:utility?5:industry?5.8:apartment?3:3.6,
  // A house's gable is wall finish, never roof tiles; foundations restrained grey.
  foundation:new THREE.Color(0x94968f),window:new THREE.Color(0x465961)};
}
