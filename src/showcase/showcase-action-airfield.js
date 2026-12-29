import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundStyle,plane,paintMap,attachGround} from '../scenery/airfield/ground.js';
import {buildingBox} from '../scenery/building-finish.js';
import {ACTION_AIRFIELD as a} from './showcase-action.js';
import {createBjorliAirfield} from '../scenery/bjorli/bjorli-airfield.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';

export function showcaseRunwayCenter(){
 return new Vector3((a.lon-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),
  a.elevation,(SHOWCASE_SITE.lat-a.lat)*111320);
}

export function createLandingAirfield(scene,terrain){
 const origin=showcaseRunwayCenter(),viewer=new Vector3();
 // The authored facilities use metres east and south of ENLB. Terrain uses
 // the showcase latitude for its longitude scale and absolute elevations.
 const eastScale=Math.cos(SHOWCASE_SITE.lat*Math.PI/180)/Math.cos(a.lat*Math.PI/180);
 const field=createBjorliAirfield({scene,isReady:()=>terrain.hasTerrain,getTerrainRevision:()=>0,
  sampleHeight:(x,z)=>terrain.heightAt(origin.x+x*eastScale,origin.z+z)});
 field.root.position.set(origin.x,0,origin.z);field.root.scale.x=eastScale;
 return {update(position,inMolde,time){
  if(inMolde){field.root.visible=false;return;}
  viewer.set((position.x-origin.x)/eastScale,position.y,position.z-origin.z);
  field.update(viewer,time);
 },dispose:field.dispose};
}

// Local runway dressing for the action shot, not a replacement airport model.
export function createActionAirfield(scene){
 const group=attachGround(scene,new GroundPart());group.name='Action showcase · Bjorli launch strip';group.visible=false;
 group.position.copyFrom(showcaseRunwayCenter());group.position.y+=.08;
 group.rotation.y=Math.PI-a.heading;
 const material=groundStyle({color:0x888888,roughness:.96,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 material.loadMaps=loader=>{
  const asphalt=material.map=loader.load('/textures/runway/clean_asphalt_diff_1k.jpg');
  asphalt.colorSpace='srgb';asphalt.tile=true;asphalt.repeat.set(4,160);
  material.loadMaps=null;
  material.addEventListener('dispose',()=>asphalt.dispose(),{once:true});
 };
 const strip=new GroundPart(plane(a.width,a.length),material);strip.rotation.x=-Math.PI/2;strip.receiveShadow=true;group.add(strip);
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=4096;const c=canvas.getContext('2d');
 c.fillStyle='#e6e2d6';for(let y=190;y<3900;y+=150)c.fillRect(62,y,4,65);
 for(const [number,y,rotation] of [['12',140,Math.PI],['30',3956,0]]){c.save();c.translate(64,y);c.rotate(rotation);c.scale(1,2);c.font='bold 40px Arial';c.textAlign='center';c.fillText(number,0,0);c.restore();}
 const paint=paintMap(canvas);
 const markings=new GroundPart(plane(a.width,a.length),groundStyle({map:paint,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));markings.rotation.x=-Math.PI/2;markings.position.y=.015;group.add(markings);
 const winch=new GroundPart(buildingBox(),groundStyle({color:0xdaba4c,roughness:.8}));winch.scale.set(2,1.4,3);winch.position.set(0,.7,440);group.add(winch);
 return group;
}
