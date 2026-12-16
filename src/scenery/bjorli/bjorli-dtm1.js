let pixels=null;
// The grid worker clones the decoded raster once. Physics keeps the original.
export function bjorliDtm1Grid(){return pixels;}
export async function loadBjorliDtm1(){
 const image=new Image();image.src='/terrain/bjorli-dtm1.png';await image.decode();
 if(image.naturalWidth!==2000||image.naturalHeight!==2000)throw new Error('Unexpected DTM1 dimensions');
 const c=document.createElement('canvas');c.width=c.height=2000;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);pixels=ctx.getImageData(0,0,2000,2000).data;
}
export function sampleDtm1Grid(data,east,south,fallback){
 const edge=999.5-Math.max(Math.abs(east),Math.abs(south));if(!data||edge<=0)return fallback;
 const x=east+999.5,y=south+999.5,ix=Math.min(1998,Math.floor(x)),iy=Math.min(1998,Math.floor(y)),fx=x-ix,fy=y-iy;
 const h=(a,b)=>{const i=(b*2000+a)*4;return ((data[i]*256+data[i+1])-1000)/10;};
 const value=(h(ix,iy)*(1-fx)+h(ix+1,iy)*fx)*(1-fy)+(h(ix,iy+1)*(1-fx)+h(ix+1,iy+1)*fx)*fy;
 const t=Math.min(1,edge/120),blend=t*t*(3-2*t);return fallback+(value-fallback)*blend;
}
export function sampleBjorliDtm1(east,south,fallback){return sampleDtm1Grid(pixels,east,south,fallback);}
