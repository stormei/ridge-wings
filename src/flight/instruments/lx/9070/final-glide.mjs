// Simulator-only straight, steady glide. Air velocities in m/s, local x east and z south.
export function interpolate(polar,cas){
 if(!Number.isFinite(cas)||cas<polar[0][0]||cas>polar.at(-1)[0])return null;
 const i=polar.findIndex(row=>row[0]>=cas),b=polar[i];
 if(b[0]===cas)return b;
 const a=polar[i-1],t=(cas-a[0])/(b[0]-a[0]);
 return [cas,a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
}
export function optimum(polar,mc,tail,cross,scale=1){
 if(![mc,tail,cross,scale].every(Number.isFinite)||scale<=0||mc<0)return null;
 let best=null;
 for(const [cas,v,w,flap] of polar){
  const square=(v*scale)**2-cross**2;
  if(!(square>0&&w>0))continue;
  const gs=Math.sqrt(square)+tail,sink=w*scale;
  if(!(gs>0))continue;
  const cost=(sink+mc)/gs;
  if(!best||cost<best.cost)best={cas,flap,gs,sink,cost,ratio:gs/sink};
 }
 return best;
}
export function finalGlide(polar,f,goal,mc,reserve,height,regional=false){
 if(!goal||![f.x,f.z,f.altitudeM,f.windEast,f.windNorth,goal.x,goal.z,goal.elevationM,reserve].every(Number.isFinite)||reserve<0)return null;
 const dx=goal.x-f.x,dn=f.z-goal.z,distance=Math.hypot(dx,dn);
 if(distance<1)return null;
 const tail=(dx*f.windEast+dn*f.windNorth)/distance;
 const cross=(dn*f.windEast-dx*f.windNorth)/distance;
 const select=value=>optimum(polar,value,tail,cross,f.scale);
 const best=select(mc);
 if(!best)return null;
 const zero=select(0),loss=distance/best.ratio,arrival=f.altitudeM-loss;
 const required=goal.elevationM+reserve+loss,margin=f.altitudeM-required;
 const available=f.altitudeM-goal.elevationM-reserve;
 const reqE=available>0?distance/available:null;
 const chevrons=reqE===null?-6:Math.sign(margin)*Math.min(6,Math.round(Math.abs(best.ratio-reqE)));
 // One sample per metre on the original local chart. On regional legs
 // use at most 10 m between samples, keeping 1 m in the airfield survey.
 // A 1.5 km circle encloses that entire 2 km square.
 const wide=regional&&Math.max(Math.abs(f.x),Math.abs(f.z),Math.abs(goal.x),Math.abs(goal.z))>8000;
 const count=Math.min(wide?21000:20000,Math.ceil(distance/(wide?10:1)));
 let min=null,at=null,gap=distance>count*(wide?10:1),conflict=null;
 function check(t){
  const h=height(f.x+t*dx,f.z-t*dn);
  if(!Number.isFinite(h)){gap=true;return}
  const clearance=f.altitudeM-t*loss-h;
  if(min===null||clearance<min){min=clearance;at=t*distance}
  if(clearance<=0&&conflict===null)conflict=t;
 }
 const nearest=(f.z*dn-f.x*dx)/distance;
 const crosses=wide&&Math.abs(f.x*dn+f.z*dx)<1500*distance;
 const first=crosses?Math.max(0,Math.floor((nearest-1500)*count/distance)):count;
 const last=crosses?Math.min(count,Math.ceil((nearest+1500)*count/distance)):0;
 check(0);
 for(let i=0;i<count;i++){
  if(i>=first&&i<last)for(let j=1;j<10;j++)check((i+j/10)/count);
  check((i+1)/count);
 }
 const status=conflict!==null?'Terrain conflict':margin<0?'Below reserve':gap?'Coverage gap':'Reachable';
 return {...best,mc,tail,cross,distance,loss,arrival,above:arrival-goal.elevationM,required,margin,reqE,chevrons,
  min,at,gap,conflict,status,reserve,seconds:distance/best.gs,zeroArrival:f.altitudeM-distance/zero.ratio};
}
