// Offline only. Fit the middle silhouette against the same sampled
// foliage that anchors the high detail model. A bitset per projection
// keeps this out of both the asset payload and the flight render loop.
function fitViews(){
 const views=[0,.785398,1.570796,2.356194].map(a=>[Math.cos(a),Math.sin(a),0]);
 views.push([1,0,1],[0,1,.65]);
 return views;
}

export function silhouetteScore(points,views=fitViews()){
 const size=40;
 const masks=views.map(([c,s,tilt])=>{
  const project=p=>[size*(.5+.78*(c*p.x+s*p.z)),
   size*(.5+.78*((p.y-.5)*(1-tilt)+tilt*(c*p.z-s*p.x)))];
  const target=new Uint8Array(size*size);
  for(const p of points){
   const [x,y]=project(p);
   target[Math.floor(x)+size*Math.floor(y)]=1;
  }
  return {project,target};
 });
 return ({position,part,index})=>{
  let delta=0,total=0,area=0;
  for(const {project,target} of masks){
   const cover=new Uint8Array(size*size);
   const projected=part.map((_,i)=>project({x:position[3*i],y:position[3*i+1],z:position[3*i+2]}));
   for(let j=0;j<index.length;j+=3){
    if(!part[index[j]])continue;
    const [x,y]=projected[index[j]],[bx,by]=projected[index[j+1]],[cx,cy]=projected[index[j+2]];
    const u=bx-x,v=by-y,p=cx-x,q=cy-y,det=u*q-v*p;
    if(!det)continue;
    for(let row=Math.max(0,Math.floor(Math.min(y,by,cy)));row<Math.min(size,Math.max(y,by,cy));row++){
     for(let col=Math.max(0,Math.floor(Math.min(x,bx,cx)));col<Math.min(size,Math.max(x,bx,cx));col++){
      const dx=col+.5-x,dy=row+.5-y,a=(dx*q-dy*p)/det,b=(u*dy-v*dx)/det;
      if(a>=0&&b>=0&&a+b<=1)cover[row*size+col]=1;
     }
    }
   }
   for(let i=0;i<cover.length;i++){
    area+=cover[i];delta+=target[i]^cover[i];total+=target[i]|cover[i];
   }
  }
  return {area,error:delta/total};
 };
}
