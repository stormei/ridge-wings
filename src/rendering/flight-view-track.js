// Opt-in graphics benchmark. Replay a recorded draw pose per rendered frame
// while JSBSim is paused in the cockpit inspector. No flight state is written
// back to the FDM and no application data is sent to a remote endpoint.
export function createViewTrack(canvas,mode,inspection){
 if(mode!=='record'&&!(mode==='replay'&&inspection))return null;
 let rows=[],cursor=0,playing=false,recording=false;
 function load(poses){
  if(mode!=='replay'||!Array.isArray(poses)||!poses.length||poses.length>10000||
     !poses.every(row=>Array.isArray(row)&&row.length===14&&row.every(Number.isFinite)))throw Error('Invalid cockpit view track');
  rows=poses;cursor=0;playing=false;
 }
 function apply(aircraft,camera,position){
  if(recording&&rows.length<10000){
   const row=[];aircraft.position.toArray(row);
   aircraft.quaternion.toArray(row,3);camera.position.toArray(row,7);camera.quaternion.toArray(row,10);
   rows.push(row);
  }else if(mode==='replay'&&rows.length){
   const row=rows[cursor];
   aircraft.position.set(row[0],row[1],row[2]);aircraft.quaternion.set(...row.slice(3,7));
   position.set(aircraft.position.x,aircraft.position.y,aircraft.position.z);
   camera.position.set(...row.slice(7,10));camera.quaternion.set(...row.slice(10,14));
   aircraft.updateMatrixWorld(true);camera.updateMatrixWorld(true);
   if(playing&&++cursor===rows.length){cursor--;playing=false;}
  }
 }
 canvas.flightViewTrack=mode==='record'?{
  start(){rows=[];recording=true;},
  stop(){recording=false;return rows;}
 }:{load,play(){if(!rows.length)throw Error('No recorded poses');cursor=0;playing=true;},
    get playing(){return playing;}};
 return {apply,dispose(){delete canvas.flightViewTrack;rows=[];}};
}

// Recognize the scenery viewer's landscape transform, including interpolated
// tracks. The AS 33 Me is aligned with the gaze and placed five metres aft.
// A URL alone cannot distinguish those poses from a cockpit replay.
export function landscapePose(aircraft,camera){
 const a=aircraft.quaternion,{x,y,z,w}=camera.quaternion;
 // Compare against camera orientation times a half-turn around local Y.
 const dot=-a.x*z+a.y*w+a.z*x-a.w*y;
 if(!(Math.abs(Math.abs(dot)-1)<1e-7))return false;
 const origin=aircraft.position,eye=camera.position;
 const dx=origin.x-eye.x-10*(x*z+w*y);
 const dy=origin.y-eye.y-10*(y*z-w*x);
 const dz=origin.z-eye.z-5*(1-2*(x*x+y*y));
 return dx*dx+dy*dy+dz*dz<.0001;
}
