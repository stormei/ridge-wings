// Metres from the nearest pavement edge or water boundary. Rasterise only
// narrow segment bounds and take the union at junctions.
export function groundMargins(p,n,spans,photo){
 const stride=n+1,length=stride*stride;
 const road=new Float32Array(length).fill(16),bank=new Float32Array(length).fill(16);
 const access=new Float32Array(length).fill(16);
 const dx=(p[3*n]-p[0])/n,dz=(p.at(-1)-p[2])/n;
 if(!(dx>0&&dz>0))return {road,bank,access};
 let roadSurvey=false,waterSurvey=false;
 function trace(x,z,u,v,r){
  const pad=r<0?4-r:r+13,ax=u-x,az=v-z,inv=1/(ax*ax+az*az||1);
  const left=Math.max(0,Math.floor((Math.min(x,u)-pad-p[0])/dx)),right=Math.min(n,Math.ceil((Math.max(x,u)+pad-p[0])/dx));
  const top=Math.max(0,Math.floor((Math.min(z,v)-pad-p[2])/dz)),bottom=Math.min(n,Math.ceil((Math.max(z,v)+pad-p[2])/dz));
  const field=r<0?access:r>0?road:bank;
  r=Math.abs(r);
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
   const k=row*stride+col,a=p[k*3]-x,b=p[k*3+2]-z,t=Math.min(1,Math.max(0,(a*ax+b*az)*inv));
   const d=Math.sqrt((a-t*ax)**2+(b-t*az)**2)-r;
   if(d<field[k])field[k]=d;
   if(d<12){
    if(field===road)roadSurvey=true;
    else if(field===bank)waterSurvey=true;
   }
  }
 }
 for(let i=0;i<spans.length;i+=5)trace(spans[i],spans[i+1],spans[i+2],spans[i+3],spans[i+4]);
 // At photographic sites accept only sustained, narrow neutral corridors
 // with live vegetation on both sides. Don't sculpt these as surveyed cuts.

 const photoRoad=!roadSurvey,photoBank=!waterSurvey;
 if(!roadSurvey||!waterSurvey){
  const labels=new Uint8Array(256*256);
  for(let j=0;j<labels.length;j++){
   const k=j*4,r=photo[k],g=photo[k+1],b=photo[k+2];
   if(photo[k+3]&&g<209)labels[j]=b>r+16&&g>r+8&&b>g-9?3:
    g-.46*r-.54*b>12?1:g>64&&Math.abs(g-b)+Math.abs(g-r)<14?2:0;
  }
  for(let j=4;j<252;j++)for(let i=4;i<252;i++){
   const k=j*256+i,label=labels[k];
   if(label!==2&&label!==3)continue;
   const idx=Math.round((j+.5)*n/256)*stride+Math.round((i+.5)*n/256);
   const x=p[3*idx],z=p[3*idx+2];
   if(photoBank&&label===3){
    if((labels[k-1]===1&&labels[k+1]===3)||(labels[k+1]===1&&labels[k-1]===3)||
       (labels[k-256]===1&&labels[k+256]===3)||(labels[k+256]===1&&labels[k-256]===3))trace(x,z,x,z,0);
   }else if(photoRoad&&label===2){
    for(const a of [1,256,255,257]){
     const b=a===1?256:a===256?1:a===255?257:255;
     if(labels[k-a]===2&&labels[k+a]===2&&labels[k+2*a]===2&&labels[k-2*a]===2&&
        labels[k+3*b]===1&&labels[k-3*b]===1){trace(x,z,x,z,2.5);break;}
    }
   }
  }
 }
 return {road,bank,access,photoRoad,photoBank};
}
