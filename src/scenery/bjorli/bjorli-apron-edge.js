import {m75,m76,m78,m79} from './field-features.js';
import {bankOutcrops} from './m78-bank.js';
import {scatterBank} from './m76-edge.js';
import * as THREE from 'three';
import {grassStrokes} from '../../flight/bjorli-sward.js';
import {apronSides} from './bjorli-apron-height.js';

// Both narrow banks sit on the graded part of the airfield. A gravel lip
// meets the raised apron. Tufts grow beyond it, clear of the runway.
export function createApronEdge(){
 const p=[],colors=[],indices=[],tufts=[],tints=[],uv=[],faces=[];
 let seed=372;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function point(x,y,z,r,g,b){
  p.push(x,y,z);colors.push(r,g,b);
 }
 for(const side of [-1,1]){
  const at=z=>apronSides(z)[side<0?0:1];
  const begin=side<0?29:10;
  for(let i=0;i<=(66-begin)*5;i++){
   const z=begin+i/5,x=at(z),n=p.length/3;
   const h=.05+.15*THREE.MathUtils.smoothstep(66-z,0,6);
   const tone=.65+random()*.35;
   point(x-side*.18,h-.012,z,.125*tone,.114*tone,.092*tone);
   point(x+side*(.25+.54*random()),.025,z,.21*tone,.195*tone,.132*tone);
   if(i)indices.push(n-2,n-1,n,n,n-1,n+1);
  }
  // Stagger the cutouts over the bank and taper them into the mown field.
  for(let i=0;i<8250;i++){
   const z=begin+random()*(63-begin),distance=.38+random()**(m75?1.65:2.3)*(6+8*random());
   const x=at(z)+side*distance;
   if(x < -45||x>40)continue;
   const patch=m76?.5+.22*Math.sin(x*.88+1.3*Math.sin(z*.62))+.19*Math.cos(z*1.26-x*.58)+.08*(random()-.5):
    .5+.25*Math.sin(x*2+z)+.25*Math.sin(z*3);
   const reach=(m75?4:2)+7*patch+random()*5;
   const taper=(1-THREE.MathUtils.smoothstep(distance,reach*.3,reach))
    *THREE.MathUtils.smoothstep(Math.min(z-begin,63-z),0,5);
   if(taper<(m76?.045:.12))continue;
   const h=(m79?1.55:1)*(.19+(.09+.16*patch)*random())*taper;
   const dry=(m79?.46:1)*(.25*random()+.66*patch),rotation=random()*Math.PI;
   if(m79&&patch>.47&&i%9===0){
    const tint=i%4?[.89,.57,.021]:[.77,.78,.72];
    for(let j=0;j<3;j++){
     const u=x+.18*Math.cos(j*2.1),v=z+.18*Math.sin(j*2.1);
     const n=p.length/3,top=h*(.95+j*.12);
     point(u-.012,0,v,.038,.085,.014);
     point(u+.012,0,v,.061,.124,.021);
     point(u,top,v,.15,.22,.043);
     indices.push(n,n+1,n+2);
     for(let k=0;k<6;k++){
      point(u+.052*Math.cos(k*1.047),top-.02,v+.052*Math.sin(k*1.047),...tint);
      indices.push(n+2,n+3+k,n+3+(k+1)%6);
     }
    }
   }
   // A thinning stand resolves into individual blades. Keep the denser
   // grass cards only in the body of the bank, where their bases overlap.
   if(m76&&(taper<.72||distance>2.2)){
    for(let j=0;j<4;j++){
     const a=rotation+j*2.4,dx=Math.cos(a),dz=Math.sin(a);
     const root=.14*random(),u=x+root*dx,v=z+root*dz;
     const w=.012+.027*random(),n=p.length/3;
     p.push(u-dz*w,.002,v+dx*w,u+dz*w,.002,v-dx*w,
      u+dx*h*.58,h*(.67+.59*random()),v+dz*h*.58);
     // Match the light mask baked into the neighbouring grass cards.
     for(const light of [.16,.24,.68])colors.push(light*(.13+.21*dry),light*(.20+.12*dry),light*(.037+.086*dry));
     indices.push(n,n+1,n+2);
    }
    continue;
   }
   const n=tufts.length/3,angle=rotation;
   const w=((m75?.18:.12)+.21*random())*Math.sqrt(taper),c=Math.cos(angle),s=Math.sin(angle);
   for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
    const offset=(u*2-1)*w*(m76?.72+.11*v:1),lean=.22*h*v;
    tufts.push(x+offset*c-lean*s,(m76?-.008:.018)+h*v,z+offset*s+lean*c);
    uv.push(u,v);
    const light=v?1.38:.8;
    tints.push(light*(.13+.21*dry),light*(.20+.12*dry),light*(.037+.086*dry));
   }
   faces.push(n,n+1,n+2,n+1,n+3,n+2);
  }
 }
 if(m76)scatterBank(p,colors,indices);
 if(m78)bankOutcrops(p,colors,indices);
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 g.setIndex(indices);
 const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
 mesh.name='Bjorli apron gravel';
 const blades=new THREE.BufferGeometry();
 blades.setAttribute('position',new THREE.Float32BufferAttribute(tufts,3));
 blades.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
 blades.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 blades.setIndex(faces);
 const grass=new THREE.Mesh(blades,new THREE.MeshBasicMaterial({
  map:grassStrokes(),alphaTest:.42,vertexColors:true,side:THREE.DoubleSide
 }));
 grass.name='Bjorli apron grass';
 mesh.add(grass);
 return mesh;
}
