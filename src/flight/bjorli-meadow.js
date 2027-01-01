import {groundGeometry,GroundMap,smoothstep} from '../scenery/airfield/ground.js';
import {enlbGroundClutter} from '../scenery/bjorli/te3-trial.js';
import {swath} from './bjorli-flora.js';

function generator(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// The lower canopy is dense enough to survive mip filtering. Above it,
// tapered leaves and a few oat-like seed heads break the silhouette.
export function meadowLeaves(){
 const width=256,height=192,data=new Uint8Array(width*height*4),rand=generator(2701);
 function stroke(x,y,r,brightness){
  const light=Math.round(255*brightness);
  for(let i=Math.max(1,Math.ceil(x-r));i<=Math.min(width-2,x+r);i++){
   const k=4*(y*width+i);
   data[k]=data[k+1]=data[k+2]=light;
   data[k+3]=255;
  }
 }
 for(let i=0;i<108;i++){
  const root=2+rand()*252,lean=(rand()-.5)*92;
  const stem=i%13===0;
  const length=(stem?154+rand()*32:44+rand()**1.6*110)*Math.sin(Math.PI*root/width)**.24;
  const widthAtRoot=stem?1:1.2+rand()*1.9;
  const tone=.62+.36*rand();
  for(let y=0;y<length;y++){
   const t=y/length;
   const x=root+lean*t*(.18+.82*t);
   const spike=stem&&t>.86;
   const radius=spike?1.1+1.3*Math.sin((t-.86)*22):Math.max(.52,widthAtRoot*(1-t*t));
   stroke(x,y,radius,spike?.98:tone*(.35+.65*Math.sqrt(t)));
  }
 }
 // Mip filtering averages RGB even where the cutout is transparent.
 // Carry the leaf tone through those texels so tiny tufts do not collect
 // a black fringe in the last few pixels before the alpha test.
 for(let y=0;y<height;y++){
  const tone=Math.round(255*(.41+.31*Math.sqrt(y/height)));
  for(let x=0;x<width;x++){
   const k=(y*width+x)*4;
   if(!data[k+3])data[k]=data[k+1]=data[k+2]=tone;
  }
 }
 return new GroundMap(data,width,height,{anisotropy:4});
}

// Each 25 m section has its own seed. Lay the leaves in slightly different
// directions across the wheel path, short cut and taller unmown margin.
export function meadowClumps(seed,cutField=enlbGroundClutter()){
 const rand=generator(seed),spray=generator(seed+19871),positions=[],colors=[],uv=[],indices=[];
 for(let row=0;row<96;row++)for(let column=0;column<68;column++){
  const x=.55+(column+rand())*.254,z=(row+rand())*25/96-12.5;
  // Whole cycles join the next 25 m section at the same phase.
  const phase=z*(2*Math.PI/25);
  const patch=.5+.23*Math.sin(.92*x+2*phase)+.19*Math.cos(.47*x-5*phase);
  const wild=smoothstep(x+1.3*patch,11,17);
  // Thin the outer strip into the field tufts. Never thin the ends of
  // adjacent draw sections, which would expose a seam every 25 metres.
  const fringe=1-smoothstep(x+2.2*(patch-.5),12.4,17.4);
  // Alternate the lay and exposure left by adjacent mower passes.
  // Use whole cycles in z so swaths meet at the 25 m section joints.
  const line=(x+6+.11*Math.sin(phase)+.065*Math.cos(phase*3))/2.8;
  const lay=cutField?Math.tanh(2.3*Math.sin(Math.PI*line)):0;
  const seam=cutField?Math.exp(-110*(line-Math.round(line))**2):0;
  const growth=cutField?.65+.85*patch+.39*wild+.33*seam:1;
  const height=growth*fringe*swath(x,z)*(.13+.14*rand()+wild*(.15+.26*rand()))*(.78+.46*patch);
  const dry=Math.min(1,.53*patch+.34*rand()+.12*wild+(cutField?.31*seam+.14*lay:0));
  const angle=rand()*Math.PI;
  const light=(.76+.4*rand())*(cutField?.98+.16*lay+.13*seam:1);
  for(let j=0;j<2;j++){
   // Stagger roots, projected widths and lean independently. The tucked
   // base and twisted top avoid a cross when looking down from the air.
   const a=angle+j*(.48+1.6*spray())+.32*rand(),c=Math.cos(a),s=Math.sin(a);
   const rootX=x+(spray()-.5)*.19,rootZ=z+(spray()-.5)*.21;
   const twist=(spray()-.5)*.59,tilt=(spray()-.5)*.34;
   const width=.17+.105*rand(),lean=Math.min(.29,(.31+.62*rand())*height);
   const base=positions.length/3;
   const h=height*(.78+.42*rand());
   for(let v=0;v<2;v++)for(let u=0;u<2;u++){
    const side=2*u-1,offset=side*width*(v?1:.44);
    const arc=v*(lean+offset*twist);
    positions.push(rootX+c*offset-s*arc,v?h*(1+side*tilt)-.064*(1-fringe):-.054,rootZ+s*offset+c*arc+v*lay*h*.58);
    const shade=light*(cutField?(v?1.64:.38):(v?1.42:.69));
    colors.push(shade*(.073+.19*dry),shade*(.187+.098*dry),shade*(.033+.059*dry));
    uv.push(u,v);
   }
   indices.push(base,base+1,base+2,base+1,base+3,base+2);
  }
 }
 return groundGeometry(positions,{colors,uv,indices});
}
