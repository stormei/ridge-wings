// Local metres east/south. Missing heights split the profile.
export function section(from,to,height){
 if(!to||![from.x,from.z,to.x,to.z].every(Number.isFinite))return null;
 const dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz);
 if(distance<1)return null;
 const heights=Array.from({length:401},(_,i)=>{
  const h=height(from.x+dx*i/400,from.z+dz*i/400);
  return Number.isFinite(h)?h:null;
 });
 return {distance,heights};
}
// 180 successive one-second ground segments, measured at 120 Hz.
export function glide(history){
 if(history.length<181)return null;
 const points=history.slice(-181);
 let distance=0;
 for(const [i,p] of points.entries()){
  if(!p.airborne||!Number.isFinite(p.altitudeM))return null;
  if(!i)continue;
  const prev=points[i-1];
  if(p.tick-prev.tick!==120)return null;
  distance+=Math.hypot(p.x-prev.x,p.z-prev.z);
 }
 const loss=points[0].altitudeM-points.at(-1).altitudeM;
 return loss>0&&distance>0?distance/loss:null;
}

export function drawProfile(c,tools,profile,msl,ratio,g){
 const {box,text,line}=tools;
 box(0,504,480,226,'#dcedf6');
 if(!profile){text('No route',240,615,21,'#243c48');return}
 const {heights,distance}=profile;
 const valid=heights.filter(Number.isFinite);
 if(!valid.length){text('No route terrain data',240,615,20,'#243c48');return}
 const top=Math.ceil((Math.max(msl??-Infinity,g?.required??-Infinity,...valid)+80)/200)*200;
 const bottom=Math.floor((Math.min(msl??Infinity,g?.arrival??Infinity,...valid)-50)/200)*200;
 const y=h=>708-164*(h-bottom)/(top-bottom);
 const ink='#213d51';
 box(0,504,480,31,'#193649');
 text('MSL m',46,520,16);text(g?.segments?'Terrain to finish':'Terrain to goal',237,520,18);text((distance/1000).toFixed(2)+' km',419,520,17);
 for(const h of [top,(top+bottom)/2,bottom]){
  line([[56,y(h)],[456,y(h)]],'#98b6c5',1);
  text(String(h),27,y(h),15,ink,49);
 }
 const fill=c.createLinearGradient(0,544,0,708);
 fill.addColorStop(0,'#d2a76a');fill.addColorStop(1,'#7faa66');
 for(let i=0;i<400;i++){
  const a=heights[i],b=heights[i+1];
  if(a==null||b==null){box(56+i,544,1,164,i%8<4?'#b8c1c4':'#ced6d9');continue}
  box(56+i,y(a),1,708-y(a),fill);
  line([[56+i,y(a)],[57+i,y(b)]],'#405b37',1.6);
 }
 if(Number.isFinite(msl)){
  const py=y(msl);
  if(ratio){
   const end=Math.min(distance,ratio*(msl-bottom));
   line([[56,py],[56+400*end/distance,y(msl-end/ratio)]],'#59636a',2.5);
  }
  if(g){
   const goal=g.required-g.loss;
   const paths=profilePaths(msl,g,goal);
   for(const [x] of paths.flight.slice(1,-1))line([[x,544],[x,708]],'#526e9a91',1);
   const plot=(path,color,w)=>line(path.map(([x,h])=>[x,y(h)]),color,w);
   plot(paths.zero,'#f3b600',5);plot(paths.required,'#ae146d',2);
   c.save();c.setLineDash([7,4]);plot(paths.flight,'#254d66',2);c.restore();
   text('MC 0',85,719,14,'#835a00');text('MC '+g.mc.toFixed(1),172,719,14,'#ae146d');
   text('Reserve '+g.reserve+' m',355,719,14,'#173949');
  }
  line([[46,py-6],[49,py],[69,py],[61,py-3]],ink,3);
 }
 line([[456,544],[456,708]],'#ae146d',2.5);
 if(valid.length!==401)text('Coverage gap',248,563,16,ink,180,true);
}

export function profilePaths(msl,g,goal){
 const flight=[[56,msl]],required=[[56,g.required]],zero=[[56,goal+msl-g.zeroArrival]];
 for(const {part,end} of g.segments??[{part:g,end:g.distance}]){
  const x=56+400*end/g.distance;
  const previous=flight.at(-1)[1];
  flight.push([x,part.arrival]);
  required.push([x,required.at(-1)[1]-part.loss]);
  zero.push([x,zero.at(-1)[1]-(previous-part.zeroArrival)]);
 }
 return {flight,required,zero};
}
