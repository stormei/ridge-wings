// Bjorli visual grids only. Preserve the DEM sample cache and the outer
// boundary used by stitching. The positions array is the immutable input
// during the stencil pass, avoiding dependence on traversal direction.
function smooth(t){
 t=Math.max(0,Math.min(1,t));
 return t*t*(3-2*t);
}

export function shapeCliffs(positions,heights,biomes,segments,origin){
 const stride=segments+1;
 const dx=positions[3]-positions[0],dz=positions[3*stride+2]-positions[2];
 const pitch=Math.max(Math.abs(dx),Math.abs(dz));
 if(!dx||!dz||pitch>=23)return 0;
 const resolution=1-smooth((pitch-7)/16);
 let changed=0;
 for(let j=1;j<segments;j++)for(let i=1;i<segments;i++){
  const k=j*stride+i,p=3*k,y=positions[p+1];
  if(y+origin<520||biomes[k]===1||biomes[k]>2)continue;
  const gx=(positions[p+4]-positions[p-2])/(2*dx);
  const gz=(positions[p+1+3*stride]-positions[p+1-3*stride])/(2*dz);
  const grade=gx*gx+gz*gz;
  if(grade<.85)continue;
  const x=positions[p],z=positions[p+2];
  // Broad folds and narrower fracture ribs in metres, fixed across
  // overlapping rings. Avoid sharp features below the grid spacing.
  const fold=Math.sin(.008*x+.013*z);
  // Vary the strike between buttresses and pinch the gullies.
  const strike=Math.sin(.021*x-.012*z+.69*fold);
  const wave=Math.sin(.073*x-.048*z+1.9*fold+1.3*strike);
  const ribs=1-2*Math.abs(wave);
  const fracture=Math.sin(.128*z+.097*x+fold+.64*ribs);
  // A broken shelf follows height contours. Suppress its vertical
  // frequency where a single grid step crosses too many metres.
  const shelf=Math.sin(.098*y+.045*x+.03*z+1.7*fold+.71*strike);
  const ledge=Math.max(-1,Math.min(1,1.85*shelf))*(1-smooth((grade*pitch*pitch-180)/780));
  const edge=smooth(Math.min(i,j,segments-i,segments-j)/3);
  const amount=resolution*edge*smooth((grade-.85)/2.8)*smooth((y+origin-520)/220);
  const detail=resolution*(.94*fracture+.72*ledge);
  heights[k]=y+amount*(2.7*(ribs*.81+strike*.19)+detail);
  changed++;
 }
 if(changed)for(let k=0;k<heights.length;k++)positions[k*3+1]=heights[k];
 return changed;
}
