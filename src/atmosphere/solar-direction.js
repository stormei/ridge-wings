import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
export function solarDirection(date,latDeg,lonDeg){
  const rad=Math.PI/180,julian=date.getTime()/86400000+2440587.5,n=julian-2451545;
  const meanLong=(280.46+.9856474*n)*rad,anomaly=(357.528+.9856003*n)*rad;
  const ecliptic=meanLong+(1.915*Math.sin(anomaly)+.02*Math.sin(2*anomaly))*rad,obliquity=(23.439-.0000004*n)*rad;
  const rightAscension=Math.atan2(Math.cos(obliquity)*Math.sin(ecliptic),Math.cos(ecliptic)),declination=Math.asin(Math.sin(obliquity)*Math.sin(ecliptic));
  const sidereal=(18.697374558+24.06570982441908*n+lonDeg/15)*15*rad,hour=sidereal-rightAscension,lat=latDeg*rad;
  const east=-Math.cos(declination)*Math.sin(hour),north=Math.sin(declination)*Math.cos(lat)-Math.cos(declination)*Math.cos(hour)*Math.sin(lat),up=Math.sin(declination)*Math.sin(lat)+Math.cos(declination)*Math.cos(hour)*Math.cos(lat);
  return new Vector3(east,up,-north).normalize();
}
