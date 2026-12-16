import {BJORLI_VEGETATION_EXCLUSIONS as BJORLI_DATA} from './bjorli-vegetation-exclusions.js';

const CELL=320;
// A horizontal ray can only hit edges that span its row. The full rings
// contain thousands of edges and are queried by terrain, trees and lift.
function inRow(x,z,edges){
 let inside=false;
 for(let i=0;i<edges.length;i+=2){
  const a=edges[i],b=edges[i+1];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
const classCodes={forest:1,scrub:2,heath:2,grass:3,agriculture:4,wetland:5,urban:6};
const priority=['urban','agriculture','wetland','forest','scrub','heath','grass'];
export function createLandCoverIndex(data=BJORLI_DATA){
 const cells=new Map(),key=(x,z)=>`${x},${z}`;
 // Append entries in the same priority and polygon order used for overlaps.
 for(const type of priority)for(const ring of data.landCover[type]||[]){
  let left=Infinity,right=-Infinity;
  const rows=new Map();
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   left=Math.min(left,a[0]);right=Math.max(right,a[0]);
   if(a[1]===b[1])continue;
   const start=Math.floor(Math.min(a[1],b[1])/CELL),end=Math.floor(Math.max(a[1],b[1])/CELL);
   for(let z=start;z<=end;z++){
    if(!rows.has(z))rows.set(z,[]);
    rows.get(z).push(a,b);
   }
  }
  for(const [z,edges] of rows){
   const entry={code:classCodes[type],left,right,edges};
   for(let x=Math.floor(left/CELL);x<=Math.floor(right/CELL);x++){
    const k=key(x,z);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(entry);
   }
  }
 }
 return (x,z)=>{
  const candidates=cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)));
  if(candidates)for(const e of candidates)if(x>=e.left&&x<=e.right&&inRow(x,z,e.edges))return e.code;
  return 0;
 };
}
export const bjorliLandClassAt=createLandCoverIndex(BJORLI_DATA);
