// Regional subset of MET Norway's deterministic MEPS forecast. The DAP2
// server returns XDR arrays in declaration order, with maps after each Grid.
const surface=['surface_geopotential','air_temperature_2m','relative_humidity_2m',
 'air_pressure_at_sea_level','surface_air_pressure','wind_speed','wind_direction',
 'visibility_in_air','atmosphere_boundary_layer_thickness','cloud_area_fraction',
 'low_type_cloud_area_fraction','medium_type_cloud_area_fraction','high_type_cloud_area_fraction',
 'surface_downwelling_shortwave_flux_in_air','rainfall_amount'];
const upper=['air_temperature_ml','specific_humidity_ml','x_wind_ml','y_wind_ml'];
const area='[423:5:563][214:5:354]';
export const catalog='https://thredds.met.no/thredds/catalog/mepslatest/catalog.xml';
export function latestRun(xml){
 const runs=[...xml.matchAll(/urlPath="(mepslatest\/meps_det_2_5km_\d{8}T\d{2}Z\.ncml)"/g)].map(m=>m[1]).sort();
 if(!runs.length)throw Error('No deterministic MET Norway forecast');
 return runs.at(-1);
}
export function subsetURL(run,last=30){
 const query=['ap','b','time[0:1:'+last+']','latitude'+area,'longitude'+area,
  ...upper.map(k=>k+'[0:1:'+last+'][22:3:64]'+area),
  ...surface.map(k=>k+'[0:1:'+(k==='surface_geopotential'?0:last)+'][0]'+area)];
 return 'https://thredds.met.no/thredds/dodsC/'+run+'.dods?'+query.join(',').replaceAll('[','%5B').replaceAll(']','%5D');
}

export function readDAP(bytes){
 const data=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const offset=data.indexOf('Data:\n');
 if(offset<0||offset>65536)throw Error('Invalid MEPS header');
 const header=data.toString('ascii',0,offset);
 let cursor=offset+6;
 const fields=Object.create(null);
 for(const [,bits,key,shape] of header.matchAll(/Float(32|64) (\w+)((?:\[\w+ = \d+\])+);/g)){
  const count=[...shape.matchAll(/= (\d+)/g)].reduce((n,m)=>n*Number(m[1]),1);
  if(data.readUInt32BE(cursor)!==count||data.readUInt32BE(cursor+4)!==count)throw Error('Invalid MEPS array '+key);
  cursor+=8;
  if(cursor+count*(bits/8)>data.length)throw Error('Truncated MEPS array '+key);
  if(!fields[key]){
   const values=new Float64Array(count);
   for(let i=0;i<count;i++)values[i]=bits==='32'?data.readFloatBE(cursor+4*i):data.readDoubleBE(cursor+8*i);
   fields[key]=values;
  }
  cursor+=count*(bits/8);
 }
 if(cursor!==data.length)throw Error('Unexpected MEPS response');
 return fields;
}

const rad=Math.PI/180,g=9.80665;
export function windFromGrid(u,v,lon){
 // Lambert meridian convergence, tangent parallel 63.3 N, central meridian 15 E.
 const theta=(lon-15)*rad*Math.sin(63.3*rad);
 return {x:u*Math.cos(theta)+v*Math.sin(theta),z:u*Math.sin(theta)-v*Math.cos(theta)};
}
function dewPoint(vaporHpa,temperature){
 const log=Math.log(Math.max(.001,vaporHpa)/6.112);
 return Math.min(temperature,243.5*log/(17.67-log));
}
function valid(x,min,max){
 if(!Number.isFinite(x)||x<min||x>max)throw Error('Invalid MEPS value '+x+' outside '+min+'..'+max);
 return x;
}
const round=v=>Math.round(v*1000)/1000;
function column(fields,index){
 const {latitude,longitude,ap,b,time}=fields,n=latitude.length;
 const elevation=valid(fields.surface_geopotential[index]/g,-100,3500);
 const hourly={time:Array.from(time),layers:[]};
 for(let h=0;h<time.length;h++){
  const read=(key,min,max)=>valid(fields[key][h*n+index],min,max);
  const put=(key,v)=>(hourly[key]??=[]).push(round(v));
  let temp=read('air_temperature_2m',185,335)-273.15;
  const rh=read('relative_humidity_2m',0,1.2);
  put('temperature_2m',temp);
  put('dew_point_2m',dewPoint(rh*6.112*Math.exp(17.67*temp/(temp+243.5)),temp));
  put('pressure_msl',read('air_pressure_at_sea_level',80000,115000)/100);
  put('wind_speed_10m',read('wind_speed',0,120)/.514444);
  put('wind_direction_10m',read('wind_direction',0,360));
  put('visibility',read('visibility_in_air',0,1e7));
  put('boundary_layer_height',read('atmosphere_boundary_layer_thickness',0,16000));
  put('shortwave_radiation',Math.max(0,read('surface_downwelling_shortwave_flux_in_air',-5,2000)));
  put('rain',Math.max(0,read('rainfall_amount',-.01,500)));
  for(const [suffix,prefix] of [['',''],['_low','low_type_'],['_mid','medium_type_'],['_high','high_type_']]){
   put('cloud_cover'+suffix,100*read(prefix+'cloud_area_fraction',0,1.001));
  }
  // Hybrid levels follow the ground. Integrate the hypsometric equation
  // upward using layer-average virtual temperature and specific humidity.
  const ps=read('surface_air_pressure',50000,115000);
  let pressure=ps,height=0,tv=temp+273.15;
  const layers=[];
  for(let k=64;k>=22;k-=3){
   const slot=(h*15+(k-22)/3)*n+index;
   const p=valid(ap[k]+b[k]*ps,10000,pressure);
   const kelvin=valid(fields.air_temperature_ml[slot],150,335);
   const q=valid(fields.specific_humidity_ml[slot],0,.05);
   const next=kelvin*(1+.61*q);
   height+=287.05/g*(tv+next)*.5*Math.log(pressure/p);
   tv=next;pressure=p;
   if(height<=30)continue;
   const {x,z}=windFromGrid(valid(fields.x_wind_ml[slot],-180,180),valid(fields.y_wind_ml[slot],-180,180),longitude[index]);
   const t=kelvin-273.15;
   layers.push([height,p/100,x,z,t,dewPoint(q*p/(.622+.378*q)/100,t)].map(round));
  }
  if(layers.length<10||height+elevation<5000)throw Error('Incomplete MEPS vertical profile');
  hourly.layers.push(layers);
 }
 return {latitude:latitude[index],longitude:longitude[index],elevation:round(elevation),hourly,provider:'MET Norway MEPS',timezone:'GMT'};
}

export function regionalPack(fields){
 const {latitude,longitude,time}=fields;
 if(latitude.length!==29*29||longitude.length!==latitude.length||time.length<2||
  time.some((t,i)=>!Number.isFinite(t)||(i&&t-time[i-1]!==3600)))throw Error('Unexpected MEPS grid');
 const cells={};
 for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
  const lat=62.235-j*25000/111320,lon=8.245278+i*25000/(111320*Math.cos(62.235*rad));
  let closest=-1,distance=10000;
  for(let k=0;k<latitude.length;k++){
   const d=111320*Math.hypot(latitude[k]-lat,(longitude[k]-lon)*Math.cos(lat*rad));
   if(d<distance){closest=k;distance=d;}
  }
  if(closest<0)throw Error('MET Norway grid misses Bjorli region');
  cells[i+','+j]=column(fields,closest);
 }
 return cells;
}
