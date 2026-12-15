import {Vector3} from 'three';
export const views={
 Pilot:[[0,.81,-1.67],[0,.72216,-1.045],69],
 Wide:[[0,.81,-1.67],[0,.58252,-1.045],77],
 Dashboard:[[0,.721,-1.442],[0,.598,-1.008],48],
 Airspeed:[[.102,.7,-1.253],[.119,.640,-1.002],36],
 LX9070:[[.009,.665,-1.188],[0,.641,-1.010],57],
 Radio:[[-.114,.676,-1.251],[-.123,.636,-1.008],37],
 Switches:[[.023,.572,-1.19],[0,.520,-1.023],27],
 'CU-34':[[.052,.515,-1.232],[0,.46,-1.049],39],
 Stick:[[.109,.669,-1.439],[.002,.48,-1.216],50],
 Grip:[[.037,.633,-1.349],[.003,.552,-1.224],32],
 Window:[[.069,.761,-1.554],[.278,.728,-1.294],38],
 Left:[[.006,.651,-1.436],[.224,.448,-1.268],61],
 Right:[[-.01,.598,-1.427],[-.245,.424,-1.264],60],
 Outlet:[[-.117,.541,-1.28],[-.244,.472,-1.169],30],
 Ballast:[[-.055,.487,-1.225],[-.239,.428,-1.135],47],
 Pedals:[[.083,.385,-1.067],[.015,.352,-.73],48],
 Harness:[[.015,.735,-1.488],[.06,.37,-1.37],43],
 Seat:[[.57,1.62,-1.175],[0,.497,-1.45],45],
 Canopy:[[1.76,1.825,-2.74],[0,1.037,-1.197],45],
 Engine:[[-3.5,1.63,-1.86],[0,1.15,-2.57],40],
 Gear:[[1.59,-.68,-.63],[0,.16,-1.73],43],
 Exterior:[[7,4.8,12.9],[0,.603,-2.86],46]
};

// Close views are real eye positions within the same model. Flight continues.
export function createMasterViews(visual,active,setFov){
 const select=document.createElement('select');
 select.setAttribute('aria-label','Cockpit views');
 select.style.cssText='position:fixed;bottom:12px;left:12px;z-index:94;background:#112533ed;color:#f3faff;border:1px solid #889fad;border-radius:7px;padding:10px;font:600 13px system-ui;cursor:pointer';
 for(const key of ['Pilot','Wide','Dashboard','LX9070','Radio','Airspeed','Switches','CU-34','Left','Right','Window','Ballast','Outlet','Stick','Grip','Pedals','Harness']){
  select.add(new Option(key==='Pilot'?'Cockpit views':key,key));
 }
 select.hidden=true;document.body.append(select);
 const target=new Vector3();
 let focus=null;
 function reset(){
  if(focus)setFov(null);
  select.value='Pilot';focus=null;
 }
 select.onchange=()=>{
  select.blur();
  if(select.value==='Pilot'){reset();return;}
  focus=views[select.value];
  setFov(focus[2],select.value==='Wide');
 };
 return {
  reset,
  frame(camera,up){
   const enabled=active();
   if(select.hidden===enabled)select.hidden=!enabled;
   if(!enabled){reset();return;}
   if(!focus)return;
   const [position,aim]=focus;
   visual.model.localToWorld(camera.position.fromArray(position));
   visual.model.localToWorld(target.fromArray(aim));
   camera.up.copy(up);camera.lookAt(target);
  },
  dispose(){select.remove();}
 };
}
