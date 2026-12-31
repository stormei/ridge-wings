// The grid builder computes east once per column and south once per row.
// Preserve the original Float32 samples instead of reprojecting the bounds.
export function gridAxes(positions,segments){
 const stride=segments+1,axes=new Float32Array(2*stride);
 for(let i=0;i<stride;i++){
  axes[i]=positions[3*i];
  axes[stride+i]=positions[3*i*stride+2];
 }
 return axes;
}

export function expandAxes(axes,segments){
 const stride=segments+1,p=new Float32Array(3*stride*stride);
 for(let j=0,k=0;j<stride;j++)for(let i=0;i<stride;i++,k+=3){
  p[k]=axes[i];p[k+2]=axes[stride+j];
 }
 return p;
}

// Same triangle order, cross product and Float32 accumulation as Three.
// Regular terrain triangles always have three distinct vertices.
export function gridSurface(positions,index,reuseNormals){
 const p=positions,normals=reuseNormals?.fill(0)??new Float32Array(p.length);
 for(let i=0;i<index.length;i+=3){
  const a=3*index[i],b=3*index[i+1],c=3*index[i+2];
  const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2];
  const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2];
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  normals[a]+=nx;normals[a+1]+=ny;normals[a+2]+=nz;
  normals[b]+=nx;normals[b+1]+=ny;normals[b+2]+=nz;
  normals[c]+=nx;normals[c+1]+=ny;normals[c+2]+=nz;
 }
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 for(let i=0;i<p.length;i+=3){
  x0=Math.min(x0,p[i]);y0=Math.min(y0,p[i+1]);z0=Math.min(z0,p[i+2]);
  x1=Math.max(x1,p[i]);y1=Math.max(y1,p[i+1]);z1=Math.max(z1,p[i+2]);
  const x=normals[i],y=normals[i+1],z=normals[i+2];
  const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
  normals[i]=x*scale;normals[i+1]=y*scale;normals[i+2]=z*scale;
 }
 const cx=(x0+x1)*.5,cy=(y0+y1)*.5,cz=(z0+z1)*.5;
 let r2=0;
 for(let i=0;i<p.length;i+=3){
  const x=p[i]-cx,y=p[i+1]-cy,z=p[i+2]-cz;
  r2=Math.max(r2,x*x+y*y+z*z);
 }
 return {positions,normals,box:{min:[x0,y0,z0],max:[x1,y1,z1]},
  sphere:{center:[cx,cy,cz],radius:Math.sqrt(r2)}};
}
