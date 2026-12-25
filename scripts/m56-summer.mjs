// Bake three sets of leaf masks and a bark tile into one linear atlas.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {deflateSync} from 'node:zlib';
import {alpineSprays} from './m55-sprays.mjs';

function barkTile(){
  let state=37777;
  const random=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const field=Float32Array.from({length:65536},random);
  const at=(x,y)=>field[(x&255)+256*(y&255)];
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
    return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
  }
  const pixels=new Uint8ClampedArray(256*256*4);
  const height=(u,v)=>{
    const x=u*27+noise(u*8,v*5)*1.5+noise(u*36,v*19)*.51;
    const scale=noise(x,v*11);
    return .24+.58*scale+.22*noise(x*3,v*32)-.34*Math.max(0,1-Math.abs(scale-.42)*11);
  };
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const u=x/256,v=y/256,i=(y*256+x)*4;
    // Fissured conifer bark, transverse relief, birch lenticels and grain.
    const grain=at(x,y)-.5;
    pixels[i]=255*(height(u,v)+.19*grain);
    pixels[i+1]=128+340*(height(u-1/256,v)-height(u+1/256,v));
    pixels[i+2]=255*Math.min(1,Math.max(0,(noise(u*18,v*96+noise(u*9,v*4)*2)-.68)*5));
    pixels[i+3]=255*(.65*noise(u*5,v*8)+.35*at(x,y));
  }
  return pixels;
}

export function summerAtlas(){
  const atlas=new Uint8Array(512*512*4);
  for(let tile=0;tile<4;tile++){
    const source=tile===3?barkTile():alpineSprays(tile);
    for(let y=0;y<256;y++){
      atlas.set(source.subarray(y*1024,(y+1)*1024),((tile>>1)*256+y)*2048+(tile&1)*1024);
    }
  }
  return atlas;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  writeFileSync(new URL('../public/vegetation/sprays-m56.bin',import.meta.url),deflateSync(summerAtlas()));
}
