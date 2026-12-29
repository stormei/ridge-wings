import earcut from 'earcut';

// Tiles are authored in east/south metres. The main lake uses local XY
// with south negated, then rotates onto the ground like the sea grid.
export function waterTriangles(rings,localXY=false){
 const points=[],holes=[];
 for(const [index,ring] of rings.entries()){
  const start=points.length;
  let area=0;
  for(const [x,z] of ring){
   const y=localXY?-z:z;
   if(points.length>start){
    const a=points.at(-2),b=points.at(-1);
    if(localXY&&a===x&&b===y)continue;
    area+=a*y-b*x;
   }
   points.push(x,y);
  }
  const closed=points.length>start+2&&points[start]===points.at(-2)&&points[start+1]===points.at(-1);
  if(points.length-start<(closed?8:6)){
   if(!index)return {points:[],indices:[]};
   points.length=start;
   continue;
  }
  if(index)holes.push(start/2);
  if(localXY){
   area+=points.at(-2)*points[start+1]-points.at(-1)*points[start];
   // Preserve clockwise outer rings and counterclockwise islands.
   if((area<0)===Boolean(index)){
    for(let a=start,b=points.length-2;a<b;a+=2,b-=2){
     const x=points[a],y=points[a+1];
     points[a]=points[b];points[a+1]=points[b+1];points[b]=x;points[b+1]=y;
    }
   }
  }
  if(closed)points.length-=2;
 }
 return {points,indices:earcut(points,holes)};
}
