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
   const row=aircraft.position.toArray();
   aircraft.quaternion.toArray(row,3);camera.position.toArray(row,7);camera.quaternion.toArray(row,10);
   rows.push(row);
  }else if(mode==='replay'&&rows.length){
   const row=rows[cursor];
   aircraft.position.fromArray(row);aircraft.quaternion.fromArray(row,3);
   position.copy(aircraft.position);
   camera.position.fromArray(row,7);camera.quaternion.fromArray(row,10);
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
