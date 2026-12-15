// Navigation cartography borrows the same local east/south data as the scenery.
const bounds=ring=>{let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;for(const [x,z]of ring){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}return [minX,minZ,maxX,maxZ];};
export function createMapGeography(airport,data){
 const land=[];for(const type of ['forest','agriculture','urban','grass','wetland'])for(const source of data?.landCover?.[type]??[]){const step=Math.max(1,Math.ceil(source.length/1200)),ring=source.filter((_,i)=>i%step===0||i===source.length-1);if(ring.length>2)land.push({type,ring,bounds:bounds(source)});}
 return {airport:{code:airport.icao,name:airport.shortName??airport.name,heading:airport.headingDeg,length:airport.runwayM??800},elevationM:airport.elevationM??0,land,
  roads:(data?.roads??[]).map(([x0,z0,x1,z1,width,unpaved])=>({x0,z0,x1,z1,width,unpaved,bounds:[Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1)]})),places:[]};
}
export function addMapPlaces(map,airport,rows){
 const lonScale=111320*Math.cos(airport.lat*Math.PI/180),seen=new Set(map.places.map(p=>p.name));
 for(const [name,lat,lon]of rows){const east=(lon-airport.lon)*lonScale,north=(lat-airport.lat)*111320;if(Math.hypot(east,north)>50000||seen.has(name))continue;seen.add(name);map.places.push({name,east,north});}
}
export function projectNavigationPoint(s,east,north,scale,cx,cy){
 const x=(east-s.east)*scale,y=-(north-s.north)*scale,a=s.navNorthUp?0:-s.heading*Math.PI/180;
 return [cx+x*Math.cos(a)-y*Math.sin(a),cy+x*Math.sin(a)+y*Math.cos(a)];
}
export function navigationFlightData(s,target){
 const east=target.east-s.east,north=target.north-s.north,distance=Math.hypot(east,north);
 return {bearing:distance>1?(Math.atan2(east,north)*180/Math.PI+360)%360:s.heading,distanceKm:distance/1000,
  iasKt:s.speed/1.852,altitudeM:s.altitude,varioMps:s.verticalSpeed,mc:s.mc};
}
