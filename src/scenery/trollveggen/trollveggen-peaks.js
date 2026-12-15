// Local summits in the Kartverket crest raster: maxima in a 33-cell window,
// at least 3 m above its median, within 1.05 km of the crossing.
// Raster coordinates keep the refinement tied to the original survey samples.
const summits=[[943, 847], [901, 960], [1036, 1041], [1516, 1399], [696, 896], [1367, 1364], [635, 899], [638, 892], [497, 857], [572, 866], [409, 850], [374, 830], [898, 1004], [1046, 1083], [942, 1040], [299, 780], [897, 1050], [566, 921], [1305, 1334], [333, 846], [168, 703], [1228, 1305], [1258, 1330], [1124, 1254], [1675, 1666], [1084, 1244], [389, 924], [1032, 1213], [1723, 1844], [555, 1063]];

export function summitSamples(grid,zoom){
 const samples=[],seen=new Set();
 const stepX=(grid.east-grid.west)/grid.width,stepY=(grid.north-grid.south)/grid.height;
 for(const [cx,cy] of summits){
  for(let j=-22;j<=22;j++)for(let i=-22;i<=22;i++){
   if(i*i+j*j>22*22)continue;
   const col=cx+i,row=cy+j,index=row*grid.width+col;
   if(seen.has(index))continue;
   seen.add(index);
   const lon=grid.west+(col+.5)*stepX,lat=grid.north-(row+.5)*stepY;
   const tx=(lon+180)/360*2**zoom,ty=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(zoom-1);
   samples.push({tx,ty,height:grid.data.getFloat32(index*4,grid.little)});
  }
 }
 return samples;
}

// Split each affected triangle at the survey point with the largest vertical
// error. Shared edges stay fixed and insignificant differences add no vertices.
export function summitRefinements(samples,segments,positions){
 const splits=new Map();
 for(const {u,v,height} of samples){
  const x=u*segments,y=v*segments,i=Math.floor(x),j=Math.floor(y);
  const dx=x-i,dy=y-j,second=dx+dy>1;
  const weights=second?[1-dy,1-dx,dx+dy-1]:[1-dx-dy,dy,dx];
  if(Math.min(...weights)<.005)continue;
  const a=j*(segments+1)+i,c=a+segments+1;
  const corners=second?[a+1,c,c+1]:[a,c,a+1];
  const error=height-weights.reduce((sum,w,k)=>sum+w*positions[3*corners[k]+1],0);
  const triangle=2*(j*segments+i)+Number(second);
  if(Math.abs(error)>Math.max(.15,Math.abs(splits.get(triangle)?.error??0))){
   splits.set(triangle,{u,v,height,error,weights});
  }
 }
 return splits;
}
