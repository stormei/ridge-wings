// Compare the weather field at a station with the corresponding surface
// report. Never score aircraft-altitude winds against a 10 m anemometer.
const minute=60000;
const direction=v=>Math.hypot(v.x,v.z)<.5?null:Math.round((Math.atan2(-v.x,v.z)*180/Math.PI+360)%360)%360;
const round=v=>Number.isFinite(v)?Math.round(v*100)/100:null;
export function compareStations(samples,reports,atStation){
 const byId=new Map();
 for(const r of reports){
  if(!byId.has(r.id))byId.set(r.id,[]);
  byId.get(r.id).push(r);
 }
 const rows=[];
 for(const [id,list] of byId){
  const station=list[0];
  const distance=s=>111.32*Math.hypot(station.lat-s.lat,(station.lon-s.lon)*Math.cos(station.lat*Math.PI/180));
  const nearest=samples.reduce((best,s)=>distance(s)<distance(best)?s:best);
  if(distance(nearest)>10)continue;
  const eligible=list.filter(r=>r.time<=nearest.timestamp&&nearest.timestamp-r.time<=45*minute)
   .sort((a,b)=>b.time-a.time);
  const temp=eligible.find(r=>Number.isFinite(r.temperature));
  const wind=eligible.find(r=>Number.isFinite(r.x)&&Number.isFinite(r.z));
  if(!temp&&!wind)continue;
  const row={id,passUTC:new Date(nearest.timestamp).toISOString(),distanceKm:round(distance(nearest)),elevation:station.elevation};
  // Closest-pass values include the correction. They quantify what reached
  // the simulator and must not be counted as independent validation.
  row.flightSurface={temperatureAtStationC:round(nearest.temperature+.0065*(nearest.modelGround-station.elevation)),
   speedMps:round(nearest.wind*.514444),from:round(nearest.direction),
   usedStation:nearest.stations?.some(tag=>tag.split(' ')[0]===id)??false};
  if(temp){
   const s=atStation(temp);
   const adjusted=s.profile.temperature+.0065*(s.elevation-temp.elevation);
   Object.assign(row,{temperatureUTC:new Date(temp.time).toISOString(),observedC:round(temp.temperature),
    simulatedC:round(adjusted),temperatureErrorC:round(adjusted-temp.temperature),modelGroundM:round(s.elevation)});
  }
  if(wind){
   const s=atStation(wind),v=s.profile.windLayers[0];
   const speed=Math.hypot(wind.x,wind.z),estimated=Math.hypot(v.x,v.z);
   Object.assign(row,{windUTC:new Date(wind.time).toISOString(),observedMps:round(speed),simulatedMps:round(estimated),
    observedFrom:direction(wind),simulatedFrom:direction(v),windSpeedErrorMps:round(estimated-speed),vectorErrorMps:round(Math.hypot(v.x-wind.x,v.z-wind.z))});
  }
  rows.push(row);
 }
 const mae=k=>{
  const xs=rows.map(r=>r[k]).filter(Number.isFinite);
  return {count:xs.length,meanAbsoluteError:xs.length?round(xs.reduce((n,v)=>n+Math.abs(v),0)/xs.length):null};
 };
 return {rows:rows.sort((a,b)=>a.passUTC.localeCompare(b.passUTC)),temperatureC:mae('temperatureErrorC'),
  speedMps:mae('windSpeedErrorMps'),vectorMps:mae('vectorErrorMps')};
}
