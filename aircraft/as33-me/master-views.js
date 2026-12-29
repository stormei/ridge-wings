import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
export const views={
 Pilot:[[0,.81,-1.67],[0,.72216,-1.045],69],
 Wide:[[0,.81,-1.67],[0,.58252,-1.045],77],
 Dashboard:[[0,.721,-1.442],[0,.598,-1.008],48],
 Airspeed:[[.102,.7,-1.253],[.119,.640,-1.002],36],
 LX9070:[[.009,.665,-1.188],[0,.641,-1.010],57],
 Radio:[[-.114,.676,-1.251],[-.123,.636,-1.008],37],
 Switches:[[.023,.572,-1.19],[0,.520,-1.023],27],
 'CU-34':[[.052,.515,-1.232],[0,.46,-1.049],39],
 Hands:[[0,.815,-1.655],[0,.530,-1.12],51],
 'Left hand':[[-.029,.729,-1.417],[.129,.513,-1.251],39],
 Thumb:[[.174,.589,-1.386],[0,.504,-1.221],34],
 Stick:[[.109,.669,-1.439],[.002,.48,-1.216],50],
 Grip:[[.037,.633,-1.349],[.003,.552,-1.224],32],
 Window:[[.069,.761,-1.554],[.278,.728,-1.294],38],
 Left:[[.006,.651,-1.436],[.224,.448,-1.268],61],
 Right:[[-.01,.598,-1.427],[-.245,.424,-1.264],60],
 Outlet:[[-.117,.541,-1.28],[-.244,.472,-1.169],30],
 Ballast:[[-.055,.487,-1.225],[-.239,.428,-1.135],47],
 Pedals:[[0,.556,-.981],[0,.426,-.79],86],
 Harness:[[.015,.735,-1.488],[.06,.37,-1.37],43],
 Seat:[[.57,1.62,-1.175],[0,.497,-1.45],45],
 Canopy:[[1.76,1.825,-2.74],[0,1.037,-1.197],45],
 Engine:[[-3.5,1.63,-1.86],[0,1.15,-2.57],40],
 Gear:[[1.59,-.68,-.63],[0,.16,-1.73],43],
 Wings:[[0,2.4,-18],[0,.98,-2.4],46],
 Wingtip:[[9.6,.54,-4.12],[8.54,1.75,-2.39],51],
 'Leading edge':[[1.48,1.18,-.97],[1.1,.77,-1.97],34],
 Airbrakes:[[3.7,1.64,-3.75],[2.95,1.03,-2.29],39],
 'Canopy detail':[[1.15,1.17,-.82],[0,.72,-1.51],32],
 Exterior:[[7,4.8,12.9],[0,.603,-2.86],46]
};

// Close views are real eye positions within the same model. Flight continues.
export function createMasterViews(visual,active,setFov){
 const select=document.createElement('select');
 select.setAttribute('aria-label','Cockpit views');
 select.style.cssText='position:fixed;bottom:12px;left:12px;z-index:94;background:#112533ed;color:#f3faff;border:1px solid #889fad;border-radius:7px;padding:10px;font:600 13px system-ui;cursor:pointer';
 for(const key of ['Pilot','Wide','Dashboard','LX9070','Radio','Airspeed','Switches','CU-34','Left','Right','Window','Ballast','Outlet','Hands','Stick','Grip','Thumb','Left hand','Pedals','Harness']){
  select.add(new Option(key==='Pilot'?'Cockpit views':key,key));
 }
 const toggle=new Option('Hide pilot','toggle-pilot');
 if(visual.hasPilot)select.add(toggle);
 select.hidden=true;document.body.append(select);
 const target=new Vector3(),world=new Matrix();
 let focus=null,selected='Pilot',show=true;
 function updatePilot(){
  visual.setInspectionView(selected);
  visual.setPilotVisible(show);
  toggle.hidden=selected==='Harness';
  toggle.text=show?'Hide pilot':'Show pilot';
 }
 function reset(){
  if(focus)setFov(null);
  if(selected!=='Pilot'){
   select.value=selected='Pilot';focus=null;updatePilot();
  }
 }
 select.onchange=()=>{
  select.blur();
  if(select.value===toggle.value){
   select.value=selected;show=!show;updatePilot();return;
  }
  if(select.value==='Pilot'){reset();return;}
  selected=select.value;updatePilot();
  focus=views[select.value];
  setFov(focus[2],select.value==='Wide');
 };
 return {
  reset,
  frame(camera,up,head,left,forward,settingsOpen=false){
   const enabled=active();
   if(select.hidden===enabled)select.hidden=!enabled;
   if(!enabled&&!settingsOpen){reset();return;}
   if(!focus)return;
   const [position,aim]=focus;
   camera.position.set(...position);
   Vector3.FromArrayToRef(aim,0,target);
   if(selected==='Wide'){
    // Move both endpoints to keep the sightline parallel to the original.
    target.y+=visual.eye.y-visual.model.position.y-position[1];
    target.z+=visual.eye.z-visual.model.position.z-position[2];
    const p=visual.model.position,e=visual.eye;
    camera.position.set(e.x-p.x,e.y-p.y,e.z-p.z);
   }
   // Transform the short sightline independently of the world offset.
   target.set(target.x-camera.position.x,target.y-camera.position.y,target.z-camera.position.z);
   visual.model.updateWorldMatrix(true,false);
   Matrix.FromArrayToRef(visual.model.matrixWorld.elements,0,world);
   const p=camera.position;
   const x=p.x,y=p.y,z=p.z,m=visual.model.matrixWorld.elements;
   p.set(x*m[0]+y*m[4]+z*m[8]+m[12],x*m[1]+y*m[5]+z*m[9]+m[13],x*m[2]+y*m[6]+z*m[10]+m[14]);
   Vector3.TransformNormalToRef(target,world,target);
   camera.up.set(up.x,up.y,up.z);camera.lookAt(camera.position.x+target.x,camera.position.y+target.y,camera.position.z+target.z);
   // Wide is a second flying view. Detail cameras stay fixed for picking.
   if(selected==='Wide'&&head){
    for(const k of ['x','y','z'])p[k]+=left[k]*head.sway+up[k]*head.heave+forward[k]*head.fore;
    camera.rotateY(head.yaw).rotateX(head.pitch).rotateZ(-head.roll);
   }
  },
  dispose(){select.remove();}
 };
}
