// Test pilot only. Inspect the rendered RGB neighbourhood at a candidate
// lower edge. No access to depth, source positions or sampled air.
export function shadedBase({width,height,channels,out},x,y){
 const scale=height/500;
 if(y<48*scale||y+12*scale>=height||x<36*scale||x+36*scale>=width)return false;
 let supported=0;
 for(let dx=-36;dx<=36;dx+=12){
  const index=dy=>(Math.round(y+dy*scale)*width+Math.round(x+dx*scale))*channels;
  const above=index(-10),below=index(12),body=index(-38);
  // Shaded cloud is less blue than open sky. Require contrast below
  // the shelf, with cloud still present well above it.
  const shade=out[above];
  if(shade<155&&out[above+2]-shade<55&&out[body+2]-out[body]<58&&
    (out[below+2]-out[below]>60||out[below]>shade+35))supported++;
 }
 return supported>=5;
}
