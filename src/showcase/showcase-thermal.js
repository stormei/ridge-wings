import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {GroundPart,attachGround,groundStyle,groundGeometry} from '../scenery/airfield/ground.js';
import {createLiftGuide} from '../flight/lift-guide.js';
import {thermalCore} from '../atmosphere/thermal-core.js';
// Authored strong-weather column using the gameplay thermal cross-section.
export function sharedThermalLift(core,position){return core.strength*thermalCore((position.x-core.x)/core.radius,(position.z-core.z)/core.radius,0);}
export function thermalBank(state,position,core,radius){
 const dx=core.x-position.x,dz=core.z-position.z,distance=Math.hypot(dx,dz);
 const desired=Math.atan2(dx,-dz)+Math.PI/2-Math.atan((distance-radius)/radius);
 const error=Math.atan2(Math.sin(desired-state.heading),Math.cos(desired-state.heading));
 return Clamp(error*.55,-.7,.7);
}
// Airflow cues follow the sampled column. They never affect aircraft poses.
export function createThermalCues(scene){
 const geometry=groundGeometry(new Float32Array(240*3)),points=geometry.attributes.position.array;
 const material=groundStyle({unlit:true,color:0xc5f5ff,size:1.5,transparent:true,opacity:.55,depthWrite:false});
 const group=attachGround(scene,new GroundPart(geometry,material));
 group.name='Sampled thermal airflow';group.visible=false;
 group.fillMode=Material.PointListDrawMode;
 return {update(core,time,altitude){group.visible=!!core;if(!core)return;for(let i=0;i<240;i++){
 const phase=(i/240+time*core.strength/400)%1,angle=i*2.399+time*.07,r=core.radius*(.22+.5*((i*37%101)/101));
 points[i*3]=core.x+Math.cos(angle)*r;points[i*3+1]=altitude-180+phase*400;points[i*3+2]=core.z+Math.sin(angle)*r;
 }geometry.attributes.position.needsUpdate=true;geometry.computeBoundingSphere();},dispose(){geometry.dispose();group.dispose();}};
}

// Stage the camera pass at an active parcel in the gameplay weather field.
// The offset is established at the cut; subsequent motion comes from JSBSim.
export function createLandingThermalPass(scene,weather,height,valley){
 const guide=createLiftGuide(scene);
 let core=null,air=null,nextSample=0;
 const offset=new Vector3(),position=new Vector3();
 return {
  get offset(){return offset;},get air(){return air;},get core(){return core;},
  update(enabled,time,p,heading){
   if(!enabled){core=null;air=null;nextSample=0;offset.set(0,0,0);guide.update({enabled:false});return;}
   if(time<nextSample)return;
   nextSample=time+.2;
   weather.setTime(time+240);
   if(!core){
    // Look over the valley floor at aircraft altitude. Wind can carry the
    // airborne core well away from the terrain that released the parcel.
    const center=valley??p;
    const floor=height(center.x,center.z);
    let altitude;
    for(const clearance of [1300,1100,950]){
     altitude=floor+clearance;
     const candidates=weather.sources({x:center.x,y:altitude,z:center.z})
      .filter(s=>s.top>altitude&&s.strength>.5)
      .map(s=>{
       let highest=height(s.x,s.z);
       for(let i=0;i<8;i++){
        const angle=i*Math.PI/4;
        highest=Math.max(highest,height(s.x+500*Math.cos(angle),s.z+500*Math.sin(angle)));
       }
       return {source:s,clearance:altitude-highest,distance:Math.hypot(s.x-center.x,s.z-center.z)};
      })
      .filter(c=>c.clearance>=850)
      .sort((a,b)=>(b.source.strength-a.source.strength)+(a.distance-b.distance)/1600);
     core=candidates[0]?.source;
     if(core)break;
    }
    if(!core)return;
    const radius=Math.max(85,core.radius);
    offset.set(core.x+radius*Math.cos(heading)-p.x,altitude-p.y,core.z+radius*Math.sin(heading)-p.z);
   }
   position.set(p.x,p.y,p.z).addInPlace(offset);
   const sources=weather.sources(position);
   core=sources.find(s=>s.id===core.id)??core;
   air=weather.sample(position);
   guide.update({time,enabled:true,p:position,getSources:()=>sources,lift:weather.thermal,height});
  },
  dispose(){guide.dispose();}
 };
}
