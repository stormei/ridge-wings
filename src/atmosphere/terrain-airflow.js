const clamp=(x,low,high)=>Math.min(high,Math.max(low,x));
const ramp=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};

// A bounded slope-breeze and channeling approximation. The cross-valley
// relief test avoids steering winds on an isolated slope or in a flat plain.
export function slopeWind({p,ground,agl,gx,gz,wind,sun,heating,height,regional=false}){
 const slope=Math.hypot(gx,gz);
 const sunlight=Math.max(0,(sun.y-gx*sun.x-gz*sun.z)/Math.hypot(1,slope));
 const breeze=2.6*Math.min(1,slope*5)*Math.min(1,heating*sunlight*2)*Math.exp(-agl/420);
 const out={x:wind.x,z:wind.z};
 if(!regional&&agl<900){
  const d=650,{x,z}=p;
  const xx=height(x-d,z)+height(x+d,z)-2*ground;
  const zz=height(x,z-d)+height(x,z+d)-2*ground;
  const xy=(height(x+d,z+d)+height(x-d,z-d)-height(x+d,z-d)-height(x-d,z+d))*.25;
  const contrast=Math.hypot(xx-zz,2*xy);
  const curvature=(xx+zz+contrast)*.5;
  const channel=ramp((curvature-100)/590)*ramp(contrast/420)*Math.exp(-agl/420);
  if(channel>0){
   const angle=.5*Math.atan2(2*xy,xx-zz),nx=Math.cos(angle),nz=Math.sin(angle);
   const crossWind=wind.x*nx+wind.z*nz,alongSlope=-gx*nz+gz*nx;
   const valleyBreeze=channel*clamp(alongSlope*32,-2.5,2.5)*Math.min(1,heating*1.9);
   out.x-=crossWind*nx*channel*.72+valleyBreeze*nz;
   out.z-=crossWind*nz*channel*.72-valleyBreeze*nx;
  }
 }
 if(slope>.001){out.x+=breeze*gx/slope;out.z+=breeze*gz/slope;}
 return out;
}

export function mountainWave({p,height,ground,agl,wind,stability,frequency,transmission,ridge,shelter,regional=false}){
 const speed=Math.hypot(wind.x,wind.z);
 if(speed<6||stability<.12||ridge<=0)return {wave:0,rotor:0};
 const ux=wind.x/speed,uz=wind.z/speed;
 const wavelength=clamp(2*Math.PI*speed/(frequency??(.011+stability*.007)),1700,frequency?12000:6400);
 let forcing=0,obstacle=0,lee=0,roll=0,weight=0;
 for(let step=1;step<=(regional?30:15);step++){
  const offset=step*.1,d=offset*wavelength;
  const near=height(p.x-ux*(d-165),p.z-uz*(d-165));
  const far=height(p.x-ux*(d+165),p.z-uz*(d+165));
  if(!Number.isFinite(near)||!Number.isFinite(far))continue;
  forcing+=(near-far)/330*Math.cos(offset*2*Math.PI)*Math.exp(-offset)*.4;
  obstacle=Math.max(obstacle,near-ground,far-ground);
  if(regional&&offset<1.5){
   const relief=ramp((far-ground-100)/500);
   const exposure=relief*ramp((far-near)/120)*Math.exp(-offset);
   lee=Math.max(lee,exposure);
   // Average overlapping lee slopes instead of jumping between crests.
   // One roll spans roughly six obstacle heights (Etling, ch. 9).
   if(exposure>0&&agl<620){
    const phase=d/(6*(far-ground));
    const w=exposure*(1-ramp((offset-1.1)/.4));
    roll+=w*Math.sin(2*Math.PI*Math.min(1,phase));
    weight+=w;
   }
  }
 }
 const amplitude=ridge*stability*ramp((speed-6)/6)*ramp((obstacle-110)/400);
 // Strong stable flow can carry wave lift well above the crest.
 const propagation=transmission===undefined?ramp((speed-10)/6):transmission*ramp((speed-6)/5);
 const decay=regional?2600+(transmission===undefined?6900:10400)*propagation*ramp((stability-.4)/.5):2600;
 const wave=clamp(forcing*speed*amplitude*.78,-4.5,4.5)*ramp(agl/620)*Math.exp(-Math.max(0,agl-1900)/decay);
 // Low-level separation is roughest behind significant relief, beneath
 // the wave. Kept separate from the smooth vertical wave velocity.
 const rotor=amplitude*ramp((Math.max(shelter,lee)-.08)/.6)*ramp((620-agl)/440)*ramp(agl/85);
 if(!regional)return {wave,rotor};
 // Moderate roll at 12 m/s upstream. Stronger flow approaches the
 // Oppdal encounter envelope. Gusts remain a separate fluctuation.
 const peak=Math.min(9,speed*speed/48);
 const rotorUp=rotor*peak*roll/Math.max(.08,weight);
 return {wave,rotor,rotorUp};
}
