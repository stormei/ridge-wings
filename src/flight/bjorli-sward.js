import {m76} from '../scenery/bjorli/field-features.js';
import * as THREE from 'three';
import {swath} from './bjorli-flora.js';

// One shared cutout, grown from curved strokes. Store linear brightness
// separately from the patch tint so neighbouring clumps can vary in colour.
export function grassStrokes(){
 const width=256,height=128,pixels=new Uint8Array(width*height*4);
 let seed=473;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<185;i++){
  const x=m76?random()*256:16+random()*224,lean=(random()-.5)*56;
  const length=(31+random()**1.7*94)*Math.sin(Math.PI*x/width)**(m76?.21:.45);
  const radius=1.2+random()*1.8,value=.55+.45*random();
  for(let y=0;y<length;y++){
   const t=y/length,u=x+lean*t*(.3+.7*t);
   const w=Math.max(.56,radius*(1-t*t));
   const light=Math.round(255*value*(.31+.69*t));
   for(let j=Math.max(1,Math.ceil(u-w));j<=Math.min(width-2,u+w);j++){
    const k=(y*width+j)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=light;
    pixels[k+3]=255;
   }
  }
 }
 const map=new THREE.DataTexture(pixels,width,height);
 map.generateMipmaps=true;
 map.minFilter=THREE.LinearMipmapLinearFilter;
 map.magFilter=THREE.LinearFilter;
 map.needsUpdate=true;
 return map;
}

// Stagger the roots and splay three curved-grass cutouts per tuft.
// Short, reclining leaves cover the soil when looking down from chase.
export function sward(){
 const positions=[],colors=[],uv=[],indices=[];
 let seed=991;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let row=0;row<96;row++)for(let column=0;column<66;column++){
  const x=.62+(column+random())*.256,z=(row+random())*25/96-12.5;
  const patch=.5+.22*Math.sin(x*.89+Math.cos(z*.73))+.18*Math.cos(z*1.24-x*.47)+.1*random();
  const rough=THREE.MathUtils.smoothstep(x,11,17);
  const dry=.12+.7*patch+.18*random(),cut=swath(x,z);
  const h=(.19+.095*random()+rough*.25)*cut*(.85+.48*patch);
  const a=random()*Math.PI*2;
  for(let i=0;i<3;i++){
   const angle=a+i*2.094+random()*.38,c=Math.cos(angle),s=Math.sin(angle);
   const w=.22+.115*random(),lean=i===0?.28:.07+random()*.12;
   const top=i===0?h*.47:h*(.78+.42*random());
   const start=positions.length/3;
   for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
    const offset=(2*u-1)*w;
    positions.push(x+c*offset-s*lean*v,v?top:-.012,z+s*offset+c*lean*v);
    uv.push(u,v);
    const light=(.75+.25*cut)*(v?1.5:.83);
    colors.push(light*(.128+.225*dry),light*(.232+.106*dry),light*(.048+.074*dry));
   }
   indices.push(start,start+1,start+2,start+1,start+3,start+2);
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 return geometry;
}
