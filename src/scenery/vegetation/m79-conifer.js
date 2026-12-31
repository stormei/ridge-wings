// Fold each bough along the needle spine. Local X/Z are crown diameters,
// local Y is a fraction of tree height. Each tier has its own azimuth.
export function firWhorls(kind,rand,along,vertex,part,index,vec,branch){
 const tiers=kind===0?16:11,base=kind===0?.095:.34;
 for(let i=0;i<tiers;i++){
  const t=i/tiers,count=8-Math.floor(3*t);
  const spread=kind===0?.55*(1-.86*t):.49*(.62+.43*Math.sin(t*3.8));
  for(let j=0;j<count;j++){
   const a=i*2.4+6.283185*(j+rand()*.45)/count;
   const c=Math.cos(a),s=Math.sin(a),r=spread*(.73+.42*rand());
   const y=base+t*(.98-base)+rand()*.033;
   const centre=along(y),start=part.length;
   const rise=(kind===0?-.067:.01)+.11*t+.04*rand();
   if(branch){
    // Retain the tier spacing of the photo atlas, but give the close
    // crown a woody core and individually pitched side shoots.
    branch(centre,vec(c,.18+t*.72,s).normalize(),c*r,rise,s*r,r,t);
    continue;
   }
   for(let k=0;k<3;k++){
    const f=k*.5;
    for(let l=-1;l<=1;l++){
     const w=l*r*(.31+.23*Math.sin(Math.PI*f));
     const drop=Math.abs(l)*(.033+.035*(1-t))+.03*Math.sin(Math.PI*f);
     const point=centre.clone().add(vec(c*r*f-s*w,rise*f-drop,s*r*f+c*w));
     vertex(point,vec(c-s*l,.6+t,s+c*l).normalize(),(l+1)*.5,f,1);
    }
   }
   for(const q of [0,1,3,4]){
    const u=start+q;
    index.push(u,u+1,u+3,u+1,u+4,u+3);
   }
  }
 }
}
