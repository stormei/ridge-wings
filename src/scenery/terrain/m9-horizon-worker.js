import {skyline,packSkyline} from './m9-skyline.js';

// Keep only the two byte fields between publications. Never retain source
// elevations past the request and never transfer a live terrain buffer.
const layers=[null,null];
self.onmessage=({data})=>{
 for(const [index,grid] of data){
  layers[index]=grid?{bounds:grid.bounds,segments:grid.segments,values:skyline(grid)}:null;
 }
 const pixels=packSkyline(...layers);
 self.postMessage(pixels,[pixels.buffer]);
};
