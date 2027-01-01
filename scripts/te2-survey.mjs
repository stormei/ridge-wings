// Offline only. © Kartverket, NHM DTM, CC BY 4.0. The local 1 m raster
// already uses ENLB east/south axes. See public/terrain/bjorli-dtm1-source.md.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const halo=8, diameter=2*halo+1;
const pack=value=>Math.round(128+127*Math.max(-1,Math.min(1,value)));

// Crop after filtering. Every output texel uses real neighbours across
// page boundaries. An unavailable halo cannot be replaced by clamped edges.
export function surveyWindow(dtm,left,top,width,rows){
 const {out,channels}=dtm;
 if(channels!==3||out.length!==dtm.width*dtm.height*channels)
  throw Error('Expected RGB8 Bjorli DTM1');
 if(![left,top,width,rows].every(Number.isSafeInteger)||width<1||rows<1||
    left<halo||top<halo||left+width+halo>dtm.width||top+rows+halo>dtm.height)
  throw RangeError('Survey needs a valid window and an 8 m halo');
 const height=new Uint16Array(width*rows),relief=new Uint8Array(4*height.length);
 const stride=width+2*halo+1,count=stride*(rows+2*halo+1);
 // Integral images keep box filtering independent of kernel area.
 // Integer decimetre totals for the full crop can exceed 32 bits.
 const totals=new Float64Array(count),voids=new Uint32Array(count);
 for(let z=0;z<rows+2*halo;z++){
  let sum=0,missing=0;
  for(let x=0;x<width+2*halo;x++){
   const i=((top-halo+z)*dtm.width+left-halo+x)*channels;
   const h=out[i]*256+out[i+1]-1000;
   // This export is non-negative. Sea level (encoded 1000) remains valid.
   const valid=h>=0&&h<=25000;
   if(valid)sum+=h;
   else missing++;
   if(x>=halo&&x<width+halo&&z>=halo&&z<rows+halo)
    height[(z-halo)*width+x-halo]=valid?h:65535;
   const j=(z+1)*stride+x+1;
   totals[j]=totals[j-stride]+sum;
   voids[j]=voids[j-stride]+missing;
  }
 }
 function box(data,centre,radius){
  const a=centre-radius*(stride+1),b=centre+(radius+1)*(stride+1);
  const size=2*radius+1;
  return data[b]-data[b-size]-data[a+size]+data[a];
 }
 for(let z=0;z<rows;z++)for(let x=0;x<width;x++){
  const j=(z+halo)*stride+x+halo,i=4*(z*width+x);
  if(box(voids,j,halo)){
   relief.fill(128,i,i+3);
   continue;
  }
  // Centred differences of the 3×3 mean, separated by 2 m.
  relief[i]=pack((box(totals,j+1,1)-box(totals,j-1,1))/180);
  relief[i+1]=pack((box(totals,j+stride,1)-box(totals,j-stride,1))/180);
  // Signed local prominence. +1 m above the 17×17 mean saturates at 255.
  relief[i+2]=pack((box(totals,j,1)/9-box(totals,j,halo)/(diameter*diameter))/10);
  relief[i+3]=255;
 }
 return {height,relief};
}

export function buildSurvey(){
 const png=readFileSync(new URL('../public/terrain/bjorli-dtm1.png',import.meta.url));
 if(createHash('sha256').update(png).digest('hex')!=='0ed98e8fc479545e367ce5dbc6eae459ccacab39d1dbb4759c96f00e6a9fa32c')
  throw Error('Bjorli DTM1 changed. Review survey alignment and encoding before repacking.');
 // Source (0,0) is centred at (−999.5,−999.5) m. Crop to [−500,500)².
 return surveyWindow(decodeRgbPng(png),500,500,1000,1000);
}
