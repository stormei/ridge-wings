// © Kartverket, CC BY 4.0. Local NHM exports; no terrain-service dependency in flight.
export function sampleHeightGrid(grid, east, south) {
 if(!grid)return null;
 const {data,size,span,step}=grid,x=(east-grid.east)/step,y=(south-grid.south)/step;
 if(x<0||y<0||x>span/step||y>span/step)return null;
 const ix=Math.min(size-2,Math.floor(x)),iy=Math.min(size-2,Math.floor(y)),fx=x-ix,fy=y-iy;
 const values=[data[iy*size+ix],data[iy*size+ix+1],data[(iy+1)*size+ix],data[(iy+1)*size+ix+1]];
 if(values.some(value=>value===65535))return null;
 return ((values[0]*(1-fx)+values[1]*fx)*(1-fy)+(values[2]*(1-fx)+values[3]*fx)*fy-1000)/10;
}
export function regionalTileIds(east,south,radius=25000,span=20000,extent=140000){
 const ids=[];
 for(let y=Math.max(-extent/span,Math.floor((south-radius)/span));y<=Math.min(extent/span-1,Math.floor((south+radius)/span));y++)
  for(let x=Math.max(-extent/span,Math.floor((east-radius)/span));x<=Math.min(extent/span-1,Math.floor((east+radius)/span));x++)ids.push(`${x}_${y}`);
 return ids;
}
export function createNorwayTerrain(site,{loadGrid=loadPngGrid,fetchManifest=async url=>{const r=await fetch(url);if(!r.ok)throw new Error(`Terrain manifest ${r.status}`);return r.json();},maxTiles=32}={}){
 if(!['voss','starmoen'].includes(site))return null;
 const base=`/terrain/${site}/`,cache=new Map(),pending=new Map();
 let manifest,overview,detail,lastKey='',lastFailed=0;
 async function load(meta){return {...meta,data:await loadGrid(base+meta.file,meta.size)};}
 async function init(){
  manifest=await fetchManifest(base+'manifest.json');
  if(manifest.site!==site||manifest.version!==1)throw new Error('Invalid regional terrain manifest');
  overview=await load(manifest.overview);
  try{detail=await load(manifest.detail);}catch(error){console.warn('Kartverket airfield detail unavailable',error);}
 }
 async function ensure(east,south){
  if(!manifest)return;
  const ids=regionalTileIds(east,south),key=ids.join('|');
  if(key===lastKey&&ids.every(id=>cache.has(id)))return;
  if(key===lastKey&&Date.now()-lastFailed<10000)return;
  lastKey=key;
  const wanted=new Set(ids),lookup=new Map(manifest.tiles.map(tile=>[tile.id,tile]));
  const jobs=ids.map(id=>async()=>{
   if(cache.has(id)||!lookup.has(id))return;
   if(pending.has(id))return pending.get(id);
   const job=load(lookup.get(id)).then(grid=>{cache.set(id,grid);}).finally(()=>pending.delete(id));
   pending.set(id,job);try{await job;}catch(error){lastFailed=Date.now();console.warn(`Kartverket tile ${id} unavailable; retaining overview`,error);}
  });
  for(let i=0;i<jobs.length;i+=3)await Promise.all(jobs.slice(i,i+3).map(job=>job()));
  for(const id of cache.keys())if(cache.size>maxTiles&&!wanted.has(id))cache.delete(id);
 }
 function sample(east,south,fallback){
  const grid=cache.get(`${Math.floor(east/20000)}_${Math.floor(south/20000)}`);
  const coarse=sampleHeightGrid(overview,east,south),regional=sampleHeightGrid(grid,east,south);
  let value=regional??coarse??fallback;
  const fine=sampleHeightGrid(detail,east,south);
  if(fine!==null){const edge=2000-Math.max(Math.abs(east),Math.abs(south)),t=Math.max(0,Math.min(1,edge/120));value+=(fine-value)*t*t*(3-2*t);}
  return value;
 }
 return {init,ensure,sample,get ready(){return !!overview;},get tileCount(){return cache.size;}};
}
async function loadPngGrid(url,size){
 const image=new Image();image.src=url;await image.decode();
 if(image.naturalWidth!==size||image.naturalHeight!==size)throw new Error(`Unexpected terrain dimensions: ${url}`);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const rgba=ctx.getImageData(0,0,size,size).data,data=new Uint16Array(size*size);
 for(let i=0;i<data.length;i++)data[i]=(rgba[i*4]<<8)|rgba[i*4+1];
 canvas.width=canvas.height=1;return data;
}
