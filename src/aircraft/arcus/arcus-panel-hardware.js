import {FlightStream} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

import {instrumentBuilder} from './arcus-asi-reference.js';
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
// Runtime asset rebuilds. Dimensions are interpreted manufactured profiles;
// locations come from supplied panel_hardware16 / stick_switch17 metadata.
function lathe(out,centre,axis,profile,N,{cap=false,flatCap=false,role=0,hex=false}={}){
 axis=axis.clone().normalize();const u=Math.abs(axis.x)<.9?V(1,0,0):V(0,1,0);u.addInPlace(axis.scale(-u.dot(axis))).normalize();const v=Vector3.CrossToRef(axis,u,V());
 const point=(j,a)=>centre.clone().addInPlace(axis.scale(profile[j][0])).addInPlace(u.scale(Math.cos(a)*profile[j][1])).addInPlace(v.scale(Math.sin(a)*profile[j][1]));
 const normal=(j,a)=>{const p=profile[Math.max(0,j-1)],q=profile[Math.min(profile.length-1,j+1)],dh=q[0]-p[0],dr=q[1]-p[1];return u.clone().scaleInPlace(Math.cos(a)*dh).addInPlace(v.scale(Math.sin(a)*dh)).addInPlace(axis.scale(-dr)).normalize();};
 for(let j=0;j<profile.length-1;j++)for(let i=0;i<N;i++){
  const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2,na=hex?(a+b)/2:a,nb=hex?(a+b)/2:b,uv=[[i/N,j/(profile.length-1)],[(i+1)/N,j/(profile.length-1)],[(i+1)/N,(j+1)/(profile.length-1)]];
  out.triangle(point(j,a),point(j,b),point(j+1,b),normal(j,na),normal(j,nb),normal(j+1,nb),uv,[role,role,role]);
  out.triangle(point(j,a),point(j+1,b),point(j+1,a),normal(j,na),normal(j+1,nb),normal(j+1,na),[[i/N,j/(profile.length-1)],[(i+1)/N,(j+1)/(profile.length-1)],[i/N,(j+1)/(profile.length-1)]],[role,role,role]);
 }
 if(cap){const j=profile.length-1,r=profile[j][1],rise=flatCap?0:.00010,c=centre.clone().addInPlace(axis.scale(profile[j][0]+rise)),capNormal=a=>axis.clone().addInPlace(u.scale(2*rise/r*Math.cos(a))).addInPlace(v.scale(2*rise/r*Math.sin(a))).normalize();for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;out.triangle(c,point(j,a),point(j,b),axis.clone(),capNormal(a),capNormal(b),[[.5,.5],[.5+.5*Math.cos(a),.5+.5*Math.sin(a)],[.5+.5*Math.cos(b),.5+.5*Math.sin(b)]],[role,role,role]);}}

}
export function buildArcusPanelSwitches(seat,tips=false){
 const out=instrumentBuilder(),plane=seat?1.504:2.834,dy=seat?.06:0,panelAxis=V(0,0,-1),lever=V(0,-.34,-.94).normalize();
 // Shift both toggles 12 mm toward panel centre (pilot-view right).
 for(const [x,y]of[[.180,.0512],[.204,.0495]]){
  const c=V(x,y+dy,plane),stalk=c.clone().addInPlace(panelAxis.scale(.0023));
  if(tips)lathe(out,stalk.clone().addInPlace(lever.scale(.0085)),lever,[[0,.0016],[.0006,.0021],[.0034,.0021],[.0042,.0014]],12,{cap:true});
  else{
   lathe(out,c,panelAxis,[[0,.0052],[.00025,.0052],[.00032,.0032]],12,{role:1}); // dark insulating seat
   lathe(out,c,panelAxis,[[.0001,.0048],[.0005,.0048],[.0008,.0043]],16); // eased washer
   lathe(out,c,panelAxis,[[.0008,.0038],[.002,.0038],[.0024,.0032],[.0024,.0016]],6,{hex:true}); // retaining nut, real open bore
   lathe(out,stalk,lever,[[0,.0015],[.0075,.0013],[.009,.0011]],12);
  }
 }
 const geometry=out.geometry();geometry.setAttribute('arcusSwitchRole',geometry.attributes.arcusAsiProfile);geometry.deleteAttribute('arcusAsiProfile');return geometry;
}
export function buildArcusPanelKnobs(seat){
 const out=instrumentBuilder(),plane=seat?1.504:2.834,dy=seat?.045:-.015,axis=V(0,0,-1);
 for(const[x,y]of[[.030,-.045],[.090,-.045],[.20,-.047],[.145,-.047],[-.195,-.052],[-.105,-.048]]){
  const c=V(x,y+dy,plane);
  lathe(out,c,axis,[[.0005,.0023],[.0045,.0023]],10);
  lathe(out,c,axis,[[.0043,.0039],[.0052,.0049],[.0105,.0049],[.0116,.0046],[.0121,.0039]],22,{cap:true,flatCap:true});
 }
 // Five nav-computer buttons keep the accepted arc and clear the case edge.
 for(let k=0;k<5;k++){const a=(138-k*24)*Math.PI/180,c=V(.060+.041*Math.cos(a),dy-.006+.041*Math.sin(a),plane);
  lathe(out,c,axis,[[.009,.0022],[.0125,.0018]],20,{cap:true});
 }
 const geometry=out.geometry();geometry.deleteAttribute('arcusAsiProfile');return geometry;
}
export function buildArcusPanelScrews(gauges,seat){
 const out=instrumentBuilder(),plane=seat?1.504:2.834,dy=seat?.045:-.015,axis=V(0,0,-1),centres=[];
 for(const g of gauges)for(const sx of[-1,1])for(const sy of[-1,1])centres.push([g.x+sx*g.r*.88,g.y+sy*g.r*.88,.0024]);
 for(const[x,y]of[[-.215,-.060],[.215,-.060],[-.150,.150],[.150,.150],[-.075,.207],[.075,.207]])centres.push([x,y+dy,.0032]);
 for(const [x,y,r]of centres)lathe(out,V(x,y,plane),axis,[[.00025,r],[.0014,r*.88]],12,{cap:true});
 const geometry=out.geometry(),p=geometry.attributes.position,data=new Float32Array(p.count*4);
 for(let i=0;i<p.count;i++){let nearest=centres[0],distance=Infinity;for(const c of centres){const d=(p.getX(i)-c[0])**2+(p.getY(i)-c[1])**2;if(d<distance){distance=d;nearest=c;}}data.set([p.getX(i)-nearest[0],p.getY(i)-nearest[1],nearest[2],nearest[0]*12+nearest[1]*8],i*4);}
 geometry.deleteAttribute('arcusAsiProfile');geometry.setAttribute('arcusFastenerData',new FlightStream(data,4));return geometry;
}
