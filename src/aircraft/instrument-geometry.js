import {FlightGeometry,FlightStream} from './flight-geometry.js';
import {refreshAircraftNormals} from './aircraft-mesh-details.js';

// Instrument faces use local +Z as their optical axis. Revolve an ordered
// radius / depth profile around it, sharing seam vertices for smooth normals.
export function dialProfile(profile,segments=64,closed=false){
 const positions=[],indices=[];
 for(let j=0;j<profile.length;j++){
  const [radius,z]=profile[j];
  for(let i=0;i<segments;i++){
   const angle=2*Math.PI*i/segments;
   positions.push(radius*Math.cos(angle),radius*Math.sin(angle),z);
   if(j||closed){
    const a=j*segments+i,b=j*segments+(i+1)%segments;
    const offset=j?-segments:(profile.length-1)*segments;
    indices.push(a+offset,a,b,b,b+offset,a+offset);
   }
  }
 }
 const geometry=new FlightGeometry({position:new FlightStream(Float32Array.from(positions),3)},new FlightStream(Uint16Array.from(indices),1));
 refreshAircraftNormals(geometry);
 return geometry;
}

export function dialSeal(radius,tube){
 return dialProfile(Array.from({length:8},(_,i)=>[radius+tube*Math.cos(i*Math.PI/4),-tube*Math.sin(i*Math.PI/4)]),64,true);
}
