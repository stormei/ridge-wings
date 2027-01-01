import {terrainBlockSize} from './terrain-block-bounds.js';

// Kartverket NHM DTM1 is sampled at metre cell centres, with a 120 m
// transition into DTM10. A ring must centre on unblended data before
// spending the extra vertices. A brush with a far corner is insufficient.
const core=999.5-120;
// Fixed topology during two-tile shifts allows the grid worker to reuse
// the overlapping vertices. Cap the eight-tile z18 ENLB grid at 577².
const maximum=576;

export function m8ElevationSegments(bounds,base){
 const {minX,minZ,maxX,maxZ}=bounds;
 const x=(minX+maxX)*.5,z=(minZ+maxZ)*.5;
 if(Math.max(Math.abs(x),Math.abs(z))>=core)return base;
 const span=Math.max(maxX-minX,maxZ-minZ);
 if(!(maxX>minX&&maxZ>minZ&&Number.isFinite(span)))return base;
 const count=Math.ceil(span/terrainBlockSize)*terrainBlockSize;
 return Math.max(base,Math.min(maximum,count));
}

// Refine where one metre covers more than a pixel. Keep the previous
// tier near that threshold so small changes in AGL don't rebuild a grid.
// The ordinary DTM1 / M2 topology remains the lower bound at altitude.
export function m8ResolveMetre(agl,focalPixels,previous=false){
 if(!(focalPixels>0)||!Number.isFinite(agl))return false;
 return agl<=focalPixels*(previous?1.08:.92);
}
