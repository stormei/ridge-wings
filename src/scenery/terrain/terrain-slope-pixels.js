// Send only pixels across the worker boundary. Both paths bake the same
// one-texel halo, finite differences and UNORM encoding.
export async function elevationNormalPixels({bounds,sample,size=512,yieldWork=()=>new Promise(resolve=>setTimeout(resolve,0))}){
 const {minX,minZ,maxX,maxZ}=bounds,dx=(maxX-minX)/(size-1),dz=(maxZ-minZ)/(size-1);
 const stride=size+2,heights=new Float32Array(stride*stride);
 for(let j=0;j<stride;j++){
  for(let i=0;i<stride;i++)heights[j*stride+i]=sample(minX+(i-1)*dx,minZ+(j-1)*dz);
  if(yieldWork&&j%16===15)await yieldWork();
 }
 const data=new Uint8Array(size*size*4);
 // A signed shelter proxy in the spare alpha channel. The change in
 // grade across opposite samples is positive in a hollow and zero on
 // a planar hillside. Use the existing halo and each axis' metre scale.
 // Centre code 128 is neutral. Reach full range at a .25 grade change.
 const shelterScale=127/.25,shelterX=shelterScale/dx,shelterZ=shelterScale/dz;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=(j+1)*stride+i+1;
  const x=-(heights[k+1]-heights[k-1])/(2*dx),z=-(heights[k+stride]-heights[k-stride])/(2*dz);
  const length=Math.hypot(x,1,z),o=(j*size+i)*4;
  data[o]=Math.round((x/length*.5+.5)*255);data[o+1]=Math.round((1/length*.5+.5)*255);data[o+2]=Math.round((z/length*.5+.5)*255);
  const centre=2*heights[k];
  const shelter=(heights[k+1]+heights[k-1]-centre)*shelterX+(heights[k+stride]+heights[k-stride]-centre)*shelterZ;
  data[o+3]=128+Math.round(Math.max(-127,Math.min(127,shelter/length)));
 }
 return {data,bounds,size};
}
