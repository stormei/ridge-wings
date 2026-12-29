import {apronSides} from './bjorli-apron-height.js';

// Add to the gravel batch. Vertex brightness supplies contact and canopy
// shade without separate meshes, shadow casters or transparent decals.
export function scatterBank(p,colors,indices){
 let seed=761;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 function fan(x,z,y,r,h,tint,n=6){
  const base=p.length/3;
  p.push(x,y+h,z);
  colors.push(...tint);
  for(let j=0;j<n;j++){
   const a=j*2*Math.PI/n,reach=r*(.75+.25*rand());
   p.push(x+Math.cos(a)*reach,y,z+Math.sin(a)*reach*.7);
   const light=.32+.34*rand();
   colors.push(tint[0]*light,tint[1]*light,tint[2]*light);
   indices.push(base,base+1+j,base+1+(j+1)%n);
  }
 }
 for(const side of [-1,1]){
  for(let i=0;i<540;i++){
   const z=side<0?36+rand()*16:14+rand()*41;
   const x=apronSides(z)[side<0?0:1]+side*(.85+rand()**2*3.2);
   const r=.024+.123*rand()**3,tone=.135+.23*rand();
   fan(x,z,.009,r,r*(.33+.5*rand()),[tone,tone*.92,tone*.77],5);
   if(i%7===0)fan(x+.12,z,.006,.092,.008,[.17,.095,.035],3);
  }
  // Low brush at the back of the banks, clear of benches and windsock.
  for(let i=0;i<9;i++){
   const z=side<0?36+12*rand():13+12*rand();
   const x=apronSides(z)[side<0?0:1]+side*(4.5+4*rand());
   const r=.41+.44*rand();
   fan(x,z,.008,r,.005,[.055,.064,.023],10);
   for(let j=0;j<52;j++){
    const a=rand()*Math.PI*2,d=rand()*.79;
    const u=x+r*d*Math.cos(a),v=z+r*d*Math.sin(a);
    const h=r*(1-d*d)*(.49+.39*rand());
    fan(u,v,0,.14,h,[.092+.11*rand(),.146+.14*rand(),.032+.026*rand()],4);
   }
  }
 }
}
