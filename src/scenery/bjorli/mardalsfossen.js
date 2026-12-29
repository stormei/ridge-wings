import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// East/south metres. Keep the mapped course on the terraces. Across the
// cliffs replace the centreline with successive flights to the next shelf.
const vertex=(p,u,time,grade)=>Object.assign(p,{crossStream:u,station:time,grade});
function join(g,a,b){
 if(a)for(let i=1;i<b.length;i++)g.quad(a[i-1],b[i-1],b[i],a[i],0xe0f4ff);
}

export function mardalsfossen(g,path,point){
 let clock=0;
 const impacts=[];
 function channel(points,width,start=false,end=false){
  // Round tight bends before offsetting both banks.
  const smooth=[points[0]];
  for(let i=1;i<points.length;i++)for(const t of [.25,.75])
   smooth.push(points[i].map((x,k)=>t*x+(1-t)*points[i-1][k]));
  smooth.push(points.at(-1));
  const rows=[point(points[0])];
  for(let i=1;i<smooth.length;i++){
   const a=rows.at(-1),b=point(smooth[i]),n=Math.ceil(Vector3.Distance(a,b)/2);
   for(let j=1;j<=n;j++)rows.push(point([a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n]));
  }
  let prev;
  rows.forEach((p,i)=>{
   const a=rows[Math.max(0,i-3)],b=rows[Math.min(rows.length-1,i+3)];
   const side=new Vector3(a.z-b.z,0,b.x-a.x).normalize();
   const slope=Math.abs(a.y-b.y)/Math.max(.1,Math.hypot(a.x-b.x,a.z-b.z));
   if(i)clock+=Vector3.Distance(p,rows[i-1])/(8+12*Math.min(1,slope));
   const fade=Math.min(1,start?(i+1)/12:1,end?(rows.length-i)/18:1);
   const w=width*fade*(.92+.11*Math.sin(i*.13)+.07*Math.sin(i*.32));
   const row=Array.from({length:11},(_,j)=>{
    const q=p.clone().addInPlace(side.scale(w*(j/10-.5)));
    const bed=point([q.x,q.z],.85+.12*Math.sin(j+i));
    // Avoid climbing the ravine walls at the feathered edges.
    bed.y=Math.min(bed.y,p.y+2.1);
    return vertex(bed,j/10,clock,Math.min(.94,.12+slope));
   });
   join(g,prev,row);prev=row;
  });
 }
 function plunge(from,to,width,fan){
  const lip=point(from,1),base=point(to,1);
  const drop=Math.max(1,lip.y-base.y);
  const duration=Math.sqrt(2*drop/9.81);
  const side=new Vector3(lip.z-base.z,0,base.x-lip.x).normalize();
  const steps=Math.max(30,Math.ceil(drop/2));
  // Separate streams leave the rock with different horizontal momentum.
  // Time is linear along the mesh, so features accelerate with gravity.
  for(const stream of [0,-1,1]){
   let prev;
   for(let i=0;i<=steps;i++){
    const t=i/steps;
    const p=Vector3.Lerp(lip,base,t);
    p.y=lip.y-drop*t*t;
    p.z-=Math.sin(Math.PI*t)*(4+stream*3);
    const spread=width+fan*t*t;
    const row=Array.from({length:13},(_,j)=>{
     const u=j/12,offset=stream?stream*(.24+.18*t)+(u-.5)*.38:u-.5;
     const q=p.clone().addInPlace(side.scale(spread*offset+Math.sin(t*11+stream)*t*1.6));
     q.z+=Math.sin(u*11+stream*3+t*5)*(.6+t*1.9);
     q.y=Math.max(q.y,point([q.x,q.z]).y+1.1);
     return vertex(q,u,clock+duration*t+stream*.14,(stream?3:1)+t*.96);
    });
    join(g,prev,row);prev=row;
   }
  }
  impacts.push(base);
  clock+=duration;
 }
 const upper=[-6504,-26314],pool=[-6497,-26370];
 const lower=[-6354,-26609],foot=[-6360,-26689];
 channel([...path.slice(0,3),upper],19,true);
 plunge(upper,pool,21,36);
 channel([pool,...path.slice(8,15),[-6366,-26485],...path.slice(17,20),lower],24);
 plunge(lower,foot,29,44);
 channel([foot,...path.slice(23)],32,false,true);

 // Overlapping veils on different axes give the cloud depth in a fly-by.
 // Negative grades select spray in the dedicated material.
 impacts.forEach((p,k)=>{
  for(let i=0;i<12;i++){
   const angle=i*2.4,scale=(k?1.2:1)*(1-.031*i);
   const c=p.clone().add(new Vector3(Math.sin(angle)*i*3,9+i*2.8,-12-i*2.9));
   const v=(u,h)=>{
    const x=(u-.5)*scale*136;
    return vertex(new Vector3(c.x+Math.cos(angle)*x,c.y+(h-.36)*scale*91,c.z+Math.sin(angle)*x),u,128+h,-1-i);
   };
   g.quad(v(0,0),v(0,1),v(1,1),v(1,0),0xffffff);
  }
 });
}
