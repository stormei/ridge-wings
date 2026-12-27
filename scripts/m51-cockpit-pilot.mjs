import {shadedBase} from './m50-cloud-base.mjs';

// The only scene input is an ordinary screenshot. Require a contiguous
// shadow under a sunlit crown and a broad exit from shadow to open sky.
export function visibleBase(pixels,{altitude,base,fov,pitch,heading,windFrom,windMps,closeEntry,independentErrors=false},collect){
 const {width,height,channels,out}=pixels;
 const scale=height/500,f=height/(2*Math.tan(fov*Math.PI/360)),gap=base-altitude;
 let best;
 if(gap<130)return;
 for(let x=Math.round(.23*width);x<.77*width;x+=6){
  let peak=0,shelf=0,shade=255;
  for(let y=0;y<height*.90;y+=2){
   const i=(y*width+x)*channels,r=out[i],blue=out[i+2]-r;
   if(blue<59&&r>30&&!(shelf>=8*scale&&r>shade+55&&shadedBase(pixels,x,y))){
    peak=Math.max(peak,r);
    // The brighter diffuse base must still be darker than its own crown.
    shelf=r<Math.min(145,peak-58)?shelf+2:0;
    shade=Math.min(shade,r);
    continue;
   }
   if(peak>195&&shelf>=12*scale&&shadedBase(pixels,x,y)){
    // A bright second cloud can mimic the far lip. Require some blue
    // sky below the shelf before projecting it onto the preset base.
    let sky=0;
    for(let dx=-36;dx<=36;dx+=12){
     const j=((y+Math.round(14*scale))*width+x+Math.round(dx*scale))*channels;
     if(out[j+2]-out[j]>60)sky++;
    }
    if(sky<3){peak=0;shelf=0;shade=255;continue;}
    const mid=y-.5*shelf,u=(x-width/2)/f,v=(height/2-mid)/f;
    const forward=Math.cos(pitch)-v*Math.sin(pitch),up=Math.sin(pitch)+v*Math.cos(pitch);
    const distance=gap*Math.hypot(u,forward)/up,offset=Math.atan2(u,forward);
    const score=Math.min(45,shelf/scale)+.35*(peak-shade)-55*Math.abs(offset)-distance/110;
    // Keep relative ranking useful at large gaps. The old sum could
    // reject every possible distance on a low final glide.
    const projection=40*distance/gap,windError=gap*windMps/12;
    const uncertainty=independentErrors?Math.hypot(projection,windError):projection+windError;
    if(distance>350&&distance<3000&&uncertainty<(independentErrors?Math.max(500,windError+40):500)&&score>20){
     // A rising parcel slows near cloud base. Estimate the integrated
     // drift from the briefing wind, without reading simulated air.
     const lean=gap*windMps/(closeEntry ? 2.1+.0005*gap : 3);
     const direction=windFrom+(closeEntry ? .11 : 0);
     const east=distance*Math.sin(heading+offset)+lean*Math.sin(direction);
     const south=-distance*Math.cos(heading+offset)-lean*Math.cos(direction);
     if((!closeEntry||Math.hypot(east,south)>350)&&east*Math.sin(heading)-south*Math.cos(heading)>Math.hypot(east,south)*.75){
      const candidate={x,y:mid,east,south,score,lean,direction};
      collect?.(candidate);
      if(!best||score>best.score)best=candidate;
     }
    }
   }
   peak=0;shelf=0;shade=255;
  }
 }
 return best;
}

// Serialized into the test page. Only ordinary flight instruments and
// the selected photographic bearing are available for steering.
export function visualPilot(goal,p,get,stick,trim,time){
 const {route,turns}=goal;
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const limit=(a,b)=>Math.max(-b,Math.min(a,b));
 let [x,z]=route[goal.leg];
 if(goal.leg<route.length-1&&Math.hypot(x-p.x,z-p.z)<600)[x,z]=route[++goal.leg];
 const track=Math.atan2(get('velocities/v-east-fps'),get('velocities/v-north-fps'));
 goal.heading=Math.atan2(x-p.x,p.z-z);
 let bank=limit(1.6*wrap(goal.heading-track),.32);
 const a=goal.aim;
 let cas=goal.cas;
 if(a){
  const range=Math.hypot(a.x-p.x,a.z-p.z),delta=wrap(Math.atan2(a.x-p.x,p.z-a.z)-track);
  // Enter across the projected base. A 150 m tangent could miss the
  // entire rising column before the glider even started rolling in.
  // A cloud has already been selected. If energy height is rising
  // on final approach, roll in on the near side of the same fix.
  // Never seek off-course lift or discard negative attempts.
  let entry=goal.closeEntry?140:190;
  const offset=goal.closeEntry?50:150;
  // Reduce the turn radius before the orbit. Track true energy separately
  // so the speed change itself cannot be classified as a climb.
  if(goal.closeEntry&&(a.turn||range<900))cas=57;
  if(goal.closeEntry&&range<900){
   const energy=p.y+(get('velocities/vt-fps')*.3048)**2/19.62;
   if(a.sampleTime==null||time-a.sampleTime>=2){
    if(a.sampleTime!=null){
     a.climb=(energy-a.energy)/(time-a.sampleTime);
     // Keep a short history of where energy was actually gained.
     // This is measured from altitude and airspeed after committing.
     const weight=Math.max(0,Math.min(3,a.climb));
     a.mass=.84*(a.mass??0)+weight;
     a.east=.84*(a.east??0)+weight*p.x;
     a.south=.84*(a.south??0)+weight*p.z;
    }
    a.sampleTime=time;a.energy=energy;
   }
   if(a.climb>.65)entry=550;
  }
  if(!a.turn&&range<entry)a.turn={time,y:p.y,track,angle:0,side:Math.sign(delta)||1,speed:get('velocities/vt-fps')*.3048};
  const t=a.turn;
  if(t){
   bank=t.side*.62;
   if(goal.closeEntry&&a.mass>1){
    // Ease bank heading toward the stronger side, steepen heading away.
    const forward=(a.east/a.mass-p.x)*Math.sin(track)-(a.south/a.mass-p.z)*Math.cos(track);
    bank-=t.side*limit(forward*.0012,.15);
   }
   t.angle+=t.side*wrap(track-t.track);t.track=track;
   const gain=p.y-t.y;
   if(t.angle>=4*Math.PI||time-t.time>100||gain< -22||p.y>goal.base-65){
    turns.push({time:t.time,end:time,turns:t.angle/(2*Math.PI),gain,
     energyGain:gain+((get('velocities/vt-fps')*.3048)**2-t.speed**2)/19.62});
    goal.aim=null;goal.until=time+90;
   }
  }else if(time-a.time>100)goal.aim=null;
  else bank=limit(delta-Math.sign(delta)*Math.asin(Math.min(.85,offset/range)),.55);
 }
 stick.aileron=limit((bank-get('attitude/phi-rad')-.27*get('velocities/p-rad_sec'))/.9,.45);
 const pitch=(trim.alphaDeg+trim.gammaDeg)*Math.PI/180+limit((get('velocities/vc-kts')-cas)*.007,.16);
 // Compensate the actual load as bank develops. Keep
 // the two-circle criterion and the 22 m loss limit identical.
 const pull=goal.closeEntry ? .32*(1/Math.cos(limit(get('attitude/phi-rad'),.8))-1) : .12*(1/Math.cos(bank)-1);
 stick.elevator=limit((.92*(get('attitude/theta-rad')-pitch)+.38*get('velocities/q-rad_sec')-pull)/.72,.5);
}

// Veto a diversion over rising terrain after the sky-only decision.
// Sample the approach, a wide orbit and up to 2.5 km toward the next waypoint.
// Allow 150 m for turning sink and preserve a 250 m terrain margin.
export function clearsDiversion(pose,choice,next,elevationMsl,datum){
 const x=pose.x+choice.east,z=pose.z+choice.south;
 const ceiling=datum+pose.altitude-400;
 function clear(e,s){
  const h=elevationMsl(e,s);
  return Number.isFinite(h)&&h<ceiling;
 }
 for(const [e,s] of [[pose.x,pose.z],next]){
  const steps=Math.ceil(Math.hypot(e-x,s-z)/100);
  for(let i=0;i<Math.min(steps,25);i++)if(!clear(x+(e-x)*i/steps,z+(s-z)*i/steps))return false;
 }
 const margin=pose.closeEntry?900:400;
 for(let i=-margin;i<=margin;i+=100)for(let j=-margin;j<=margin;j+=100){
  if(!clear(x+i,z+j))return false;
 }
 return true;
}
