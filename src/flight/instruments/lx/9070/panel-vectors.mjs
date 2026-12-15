// Keep geometry in metres. Scale stroke widths back to the original pixel sizes.
export function vectorLayer(water,roads){
 const shores=water.map(polygon=>{
  const path=new Path2D();
  for(const ring of [polygon.outer,...(polygon.holes??[])]){
   if(!ring.length)continue;
   path.moveTo(...ring[0]);
   for(let i=1;i<ring.length;i++)path.lineTo(...ring[i]);
   path.closePath();
  }
  return path;
 });
 const major=new Path2D(),minor=new Path2D(),allMinor=new Path2D();
 for(const [x,z,u,v,w,dirt] of roads){
  const segment=p=>{p.moveTo(x,z);p.lineTo(u,v)};
  if(w>=7)segment(major);
  else{segment(allMinor);if(!dirt)segment(minor)}
 }
 return (g,range,scale,f,s)=>{
  g.save();
  g.translate(g.canvas.width/2,g.canvas.height/2);
  g.scale(scale,scale);
  g.translate(-f.x,-f.z);
  if(s.water)for(const path of shores){
   g.fillStyle='#8ecce4';g.fill(path,'evenodd');
   g.strokeStyle='#3779ab';g.lineWidth=.9/scale;g.stroke(path);
  }
  if(s.roads){
   if(range<=12){
    g.strokeStyle='#ac8566';g.lineWidth=.8/scale;g.stroke(range>5?minor:allMinor);
   }
   g.strokeStyle='#ba544c';g.lineWidth=2.5/scale;g.stroke(major);
   g.strokeStyle='#ffe3ac';g.lineWidth=1/scale;g.stroke(major);
  }
  g.restore();
 };
}
