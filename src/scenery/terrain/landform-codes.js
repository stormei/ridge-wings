// A signed topographic position index for the material blend. Use both the
// local relief and the surveyed shoulders several metres either side. A
// plane of any grade has zero curvature. Zero is reserved for protected
// vertices and the perimeter so their original shading survives a restitch.
export function landformCodes(p,contact,n,step){
 const stride=n+1,r=Math.max(1,Math.round(6/step)),row=r*stride;
 const codes=new Uint8Array(stride*stride);
 for(let j=r;j<=n-r;j++)for(let i=j*stride+r;i<=j*stride+n-r;i++){
  const k=3*i+1,y=p[k],lift=y-contact[i];
  if(lift===0)continue;
  const mean=(p[k-3*r]+p[k+3*r]+p[k-3*row]+p[k+3*row])*.25;
  // Saturate on broken rock. On turf, 10 cm of rise over 6 m is
  // enough to begin separating a dry crown from the gullies around it.
  const form=(y-mean)/(step*r)*12+lift*1.6;
  codes[i]=16+Math.round(15*form/Math.sqrt(1+form*form));
 }
 return codes;
}
