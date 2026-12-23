// The native RG channels contain shallow and deep cells. Both elevated
// decks use B, leaving A free. Pack a correlated growth field once before
// upload so every ray sees the same groups without another texture fetch.
export function withCloudGroups(weather){
 const {width,height,data}=weather;
 if(width!==512||height!==512)throw Error('Expected the 512-square local weather map');
 const packed=new Uint8Array(data);
 for(let y=0;y<512;y++){
  for(let x=0;x<512;x++){
   // Cyclic shifts and quarter turns preserve the wrapped map's seams.
   // Broad regions from B contain smaller coherent patches from G and R.
   const broad=data[4*(((237-y)&511)+512*((x+87)&511))+2];
   const group=data[4*(((y+226)&511)+512*((371-x)&511))+1];
   const cell=data[4*(((x+113)&511)+512*((y+79)&511))];
   // Centre each band at its measured byte mean before combining.
   const strength=128+.84*(broad-127)+.8*(group-40)+.7*(cell-69);
   packed[4*(y*512+x)+3]=Math.max(0,Math.min(255,Math.round(strength)));
  }
 }
 return {width,height,data:packed};
}
