// Independent colour approximations based on LX90xx 9.55, pp. 67–68.
const palettes={
 low:[[151,196,144],[184,211,148],[213,221,157],[225,209,159],[209,182,148],[205,193,179],[249,248,239]],
 mountains:[[83,167,102],[139,193,89],[201,218,111],[241,210,115],[195,154,104],[186,163,146],[255,255,255]],
 flat:[[121,188,119],[180,211,135],[224,221,131],[240,199,135],[210,176,139],[199,183,171],[255,255,255]]
};
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function relative(bearing,track){
 return bearing==null||track==null?null:((bearing-track+540)%360)-180;
}
export function fitWidth(dx,dz,rotation,vertical=.55){
 const a=rotation*Math.PI/180;
 const width=clamp(Math.max(Math.abs(dx*Math.cos(a)+dz*Math.sin(a))/.42,Math.abs(dz*Math.cos(a)-dx*Math.sin(a))/vertical)/1000,1,200);
 return [1,1.5,2,2.5,3,4,5,6,8,10,12,16,20,25,30,40,50,75,100,150,200].find(v=>v>=width)??200;
}
export function reliefPixels(width,span,east,south,sample,{palette,shadows,offset,terrain}){
 const step=span/width,heights=new Float32Array(width*width),rgba=new Uint8ClampedArray(width*width*4);
 const colors=palettes[palette]??palettes.low,limit=palette==='flat'?1000:2000;
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const h=terrain?sample(east+(x+.5-width/2)*step,south+(y+.5-width/2)*step):0;
  heights[y*width+x]=Number.isFinite(h)?h:NaN;
 }
 for(let i=0;i<heights.length;i++){
  const h=heights[i],x=i%width,y=i/width|0,k=i*4;
  rgba[k+3]=255;
  if(!terrain){rgba.fill(255,k,k+3);continue}
  if(!Number.isFinite(h)){const grey=((x+y)%14<2)?165:191;rgba[k]=grey;rgba[k+1]=grey+6;rgba[k+2]=grey+10;continue}
  const j=clamp((h-offset)/limit*6,0,6),a=Math.min(5,Math.floor(j));
  const dx=x&&x<width-1?(heights[i+1]-heights[i-1])/(2*step):0;
  const dz=y&&y<width-1?(heights[i+width]-heights[i-width])/(2*step):0;
  const slope=Number.isFinite(dx+dz)?(.66*dx+.48*dz+.78)/Math.sqrt(1+dx*dx+dz*dz):.78;
  const shade=shadows?clamp(1+.72*(slope-.78),.48,1.22):1;
  for(let b=0;b<3;b++)rgba[k+b]=(colors[a][b]+(colors[a+1][b]-colors[a][b])*(j-a))*shade;
 }
 return rgba;
}
