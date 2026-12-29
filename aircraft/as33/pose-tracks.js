import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp,Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// Both AS 33 variants export independent LINEAR channels. Aileron and
// camber use different hinge nodes, so no clip weighting is required.
// Track times are seconds, except at the normalized controller interface.
function channel(model,track){
 const {times,values,name}=track;
 if(track.interpolation&&track.interpolation!=='LINEAR')throw Error('AS 33 requires LINEAR tracks');
 const split=name.lastIndexOf('.'),property=name.slice(split+1);
 const object=track.target??model.getObjectByName(name.slice(0,split));
 const target=object?.[property],size=values.length/times.length;
 const rotation=property==='quaternion',weights=property==='morphTargetInfluences';
 if(!target||!times.length||!Number.isInteger(size)||
    (rotation?size!==4:weights?size!==target.length:!['position','scale'].includes(property)||size!==3))
  throw Error('Unsupported AS 33 animation channel '+name);
 const Type=rotation?Quaternion:Vector3;
 const a=new Type(),b=new Type(),result=new Type();
 const initial=weights?target.slice():target.clone();
 let next=1;
 return {
  sample(time){
   // Most tracks stay at one detent. Search only on large jumps such as
   // resetting a nearly fully extended 721-key powerplant animation.
   if(next>0&&time<times[next-1]||next<times.length&&time>=times[next]){
    let lo=0,hi=times.length;
    while(lo<hi){
     const mid=(lo+hi)>>>1;
     if(times[mid]<=time)lo=mid+1;else hi=mid;
    }
    next=lo;
   }
   const prev=Math.max(0,next-1),end=Math.min(next,times.length-1);
   const t=prev===end?0:(time-times[prev])/(times[end]-times[prev]);
   if(weights){
    for(let k=0;k<size;k++)target[k]=Math.fround(Lerp(values[prev*size+k],values[end*size+k],t));
    return;
   }
   Type.FromArrayToRef(values,prev*size,a);
   Type.FromArrayToRef(values,end*size,b);
   if(rotation){
    Quaternion.SlerpToRef(a,b,t,result);
    target.set(Math.fround(result.x),Math.fround(result.y),Math.fround(result.z),Math.fround(result.w));
   }else{
    Vector3.LerpToRef(a,b,t,result);
    target.set(Math.fround(result.x),Math.fround(result.y),Math.fround(result.z));
   }
  },
  reset(){
   if(weights)for(let i=0;i<size;i++)target[i]=initial[i];
   else if(target.copyFrom)target.copyFrom(initial);else target.copy(initial);
  }
 };
}

export function bindPoseTracks(model,clips){
 const bound=new Set(),actions=new Map();
 for(const clip of clips){
  const channels=clip.tracks.map(track=>{
   if(bound.has(track.name))throw Error('Overlapping AS 33 tracks for '+track.name);
   bound.add(track.name);
   return channel(model,track);
  });
  actions.set(clip.name,{clip,channels,time:0});
 }
 return {
  actions,
  fraction(name,value){
   const action=actions.get(name);
   action.time=Clamp(value)*action.clip.duration;
  },
  update(){
   for(const action of actions.values()){
    const time=Clamp(action.time,0,action.clip.duration);
    for(const track of action.channels)track.sample(time);
   }
  },
  dispose(){
   for(const action of actions.values())for(const track of action.channels)track.reset();
   actions.clear();
  }
 };
}
