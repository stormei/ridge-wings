import {apronSides} from './bjorli-apron-height.js';

// Local metres, appended to the existing terrain-conforming gravel batch.
// Two irregular rings give the bank stones a lit cap and a buried base.
export function bankOutcrops(p,col,indices){
 let state=7801;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 for(const side of [-1,1]){
  for(let cluster=0;cluster<14;cluster++){
   const z=side<0?36+rand()*13:14+rand()*14;
   const x=apronSides(z)[side<0?0:1]+side*(2.5+rand()*2);
   for(let j=0;j<7;j++){
    const cx=x+rand()-.5,cz=z+rand()*1.7-.85;
    const radius=(.19+.24*rand())/(1+.52*j);
    const start=p.length/3,tone=.135+.13*rand(),h=radius*(.48+.49*rand());
    p.push(cx, h, cz);col.push(tone,tone*.96,tone*.88);
    for(let i=0;i<7;i++){
     const a=i*Math.PI*2/7,dx=Math.cos(a)*radius,dz=Math.sin(a)*radius*.71;
     const r=.48+.37*rand(),light=tone*(.49+.46*rand()+.16*Math.cos(a));
     p.push(cx+dx*r,h*(.53+.35*rand()),cz+dz*r,cx+dx,-.038,cz+dz);
     col.push(light,light*.96,light*.9,.039,.036,.026);
     const u=start+1+2*i,v=start+1+2*((i+1)%7);
     indices.push(start,v,u,u,v,v+1,u,v+1,u+1);
    }
   }
  }
 }
}
