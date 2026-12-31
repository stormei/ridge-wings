import {readRasterTile} from '../vegetation/raster-tile.js';

// Sparse metre grid with a one-pixel gutter. The first page holds the
// directory. Both the planting pass and ground shader read this same file.
export const pageSize=128,pitch=pageSize+2,columns=37,atlasSize=columns*pitch;
export const yardEnabled=new URLSearchParams(globalThis.location?.search).get('bjorliYards')!=='0';
let task;
export function loadYards(){
 return task??=readRasterTile('/terrain/bjorli-yards.bin',4*atlasSize**2,undefined,fetch)
  .catch(error=>{console.warn('Yard coverage unavailable',error);return null;});
}
export function yardPixel(data,x,z){
 if(Math.abs(x)>=5000||Math.abs(z)>=5000)return 0;
 const i=Math.floor(x/pageSize),j=Math.floor(z/pageSize);
 const entry=4*((j+40)*atlasSize+i+40);
 const u=data[entry],v=data[entry+1];
 if(!u&&!v)return 0;
 return 4*((v*pitch+1+Math.floor(z)-j*pageSize)*atlasSize+u*pitch+1+Math.floor(x)-i*pageSize);
}

// Reserve the lower right 16 x 16 pages for the existing 1k/2k land mask.
// One shared binding keeps the fragment stage within WebGPU's 16 textures.
export const reserve=16;
export function packLandMask(atlas,mask){
 const {width,data}=mask.image;
 if(width>pitch*reserve||atlas.length!==atlasSize**2*4)throw Error('Invalid ENLB atlas');
 const edge=atlasSize-width;
 for(let i=0;i<width;i++){
  atlas.set(data.subarray(i*width*4,(i+1)*width*4),4*((edge+i)*atlasSize+edge));
 }
 return atlas;
}
