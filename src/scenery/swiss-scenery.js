// Public geo.admin.ch XYZ imagery and TMS quantized-mesh terrain.
// © Data: swisstopo. See docs/scenery-schanis.md for sources and limitations.
export function ignImageryUrl(z,x,y){return `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM_0_19&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}`;}
export function imageryUrl(location,z,x,y){
 if(location==='wasserkuppe')return `/api/wasserkuppe-imagery/${z}/${x}/${y}.png`;
 // Downloaded regional overview; finer IGN tiles are fetched and cached on demand.
 if(location==='aubenasson'&&z===12&&x>=2089&&x<=2123&&y>=1460&&y<=1495)return `/scenery/aubenasson/imagery/${z}/${x}/${y}.jpg`;
 if(location==='aubenasson')return `/api/ign-imagery/${z}/${x}/${y}.jpg`;
 return location==='schanis'
  ? `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`
  : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

export function moldeImageryTile(loadImage,zoom,x,y){
 return withMoldeImageryTile(async(url,read)=>read(await loadImage(url)),zoom,x,y,tile=>tile);
}
export async function withMoldeImageryTile(withImage,zoom,x,y,read){
 // Missing Esri tiles can come back as successful images with text baked in.
 // Opt out and use the matching quadrant of the nearest available parent.
 for(let depth=0;depth<=Math.min(3,zoom);depth++){
  const scale=2**depth, parentX=Math.floor(x/scale), parentY=Math.floor(y/scale);
  try{
   const url=`${imageryUrl('molde',zoom-depth,parentX,parentY)}?blankTile=false`;
   return await withImage(url,image=>read({image,column:x-parentX*scale,row:y-parentY*scale,scale}));
  }catch(error){
   if(error.status!==404||depth===Math.min(3,zoom))throw error;
  }
 }
}
export function terrainTile(lat,lon,z){const span=180/2**z;return {x:Math.floor((lon+180)/span),y:Math.floor((lat+90)/span),span};}
// Rasterize the original triangles (not a new triangulation) for cheap physics
// and clipmap sampling. Quantized mesh v1 uses zigzag and high-water indices.
export function decodeTerrain(buffer,size=129){
 const d=new DataView(buffer);if(d.byteLength<92)throw new Error('Truncated terrain');
 const low=d.getFloat32(24,true),high=d.getFloat32(28,true),n=d.getUint32(88,true);
 if(!n||n>1000000||92+n*6>d.byteLength)throw new Error('Invalid terrain vertices');
 let offset=92;const arrays=[];
 for(let a=0;a<3;a++){const values=new Float64Array(n);let value=0;for(let i=0;i<n;i++){const code=d.getUint16(offset,true);offset+=2;value+=(code>>1)^(-(code&1));values[i]=a===2?low+(high-low)*value/32767:value/32767*(size-1);}arrays.push(values);}
 const width=n>65536?4:2;offset=Math.ceil(offset/width)*width;
 const triangles=d.getUint32(offset,true);offset+=4;
 if(offset+triangles*3*width>d.byteLength)throw new Error('Truncated terrain indices');
 const indices=new Uint32Array(triangles*3);let highest=0;
 for(let i=0;i<indices.length;i++){const code=width===2?d.getUint16(offset,true):d.getUint32(offset,true);offset+=width;const index=highest-code;if(index<0||index>=n)throw new Error('Invalid terrain index');indices[i]=index;if(code===0)highest++;}
 const [u,v,h]=arrays,grid=new Float32Array(size*size);grid.fill(NaN);
 for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];
  const den=(v[b]-v[c])*(u[a]-u[c])+(u[c]-u[b])*(v[a]-v[c]);if(Math.abs(den)<1e-12)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(v[a],v[b],v[c])-1e-6));y<=Math.min(size-1,Math.floor(Math.max(v[a],v[b],v[c])+1e-6));y++)
   for(let x=Math.max(0,Math.ceil(Math.min(u[a],u[b],u[c])-1e-6));x<=Math.min(size-1,Math.floor(Math.max(u[a],u[b],u[c])+1e-6));x++){
    const p=((v[b]-v[c])*(x-u[c])+(u[c]-u[b])*(y-v[c]))/den,q=((v[c]-v[a])*(x-u[c])+(u[a]-u[c])*(y-v[c]))/den;
    if(p>=-1e-6&&q>=-1e-6&&p+q<=1.000001)grid[y*size+x]=p*h[a]+q*h[b]+(1-p-q)*h[c];
   }
 }
 return {grid,size};
}
export function sampleTerrain(tile,u,v){
 const {size,grid}=tile,x=Math.max(0,Math.min(size-1,u*(size-1))),y=Math.max(0,Math.min(size-1,v*(size-1))),ix=Math.min(size-2,Math.floor(x)),iy=Math.min(size-2,Math.floor(y)),fx=x-ix,fy=y-iy;
 return (grid[iy*size+ix]*(1-fx)+grid[iy*size+ix+1]*fx)*(1-fy)+(grid[(iy+1)*size+ix]*(1-fx)+grid[(iy+1)*size+ix+1]*fx)*fy;
}
export function createSwissTerrain({signal}={}){
 const tiles=new Map(),pending=new Map();let metadata;
 const base='https://3d.geo.admin.ch/ch.swisstopo.terrain.3d/v1/';
 async function load(z,x,y){const key=`${z}/${x}/${y}`;if(tiles.has(key))return;if(pending.has(key))return pending.get(key);
  const job=(async()=>{metadata??=fetch(base+'layer.json',{signal}).then(r=>{if(!r.ok)throw new Error('Swiss terrain metadata unavailable');return r.json();});const meta=await metadata;
   const path=meta.tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y).replace('{version}',meta.version);
   const response=await fetch(base+path,{signal,headers:{Accept:'application/vnd.quantized-mesh,application/octet-stream;q=0.9'}});if(!response.ok)throw new Error(`Swiss terrain ${response.status}`);
   tiles.set(key,decodeTerrain(await response.arrayBuffer()));
   // Bound CPU elevation memory during long cross-country flights (~51 MiB).
   while(tiles.size>768)tiles.delete(tiles.keys().next().value);
  })().finally(()=>pending.delete(key));pending.set(key,job);return job;
 }
 return {
  async ensure(north,west,south,east,z){const a=terrainTile(south,west,z),b=terrainTile(north,east,z),jobs=[];for(let y=a.y;y<=b.y;y++)for(let x=a.x;x<=b.x;x++)jobs.push([z,x,y]);for(let i=0;i<jobs.length;i+=4)await Promise.all(jobs.slice(i,i+4).map(p=>load(...p)));},
  sample(lat,lon,fallback){for(let z=14;z>=8;z--){const {x,y,span}=terrainTile(lat,lon,z),key=`${z}/${x}/${y}`,tile=tiles.get(key);if(tile){tiles.delete(key);tiles.set(key,tile);const h=sampleTerrain(tile,(lon+180)/span-x,(lat+90)/span-y);if(Number.isFinite(h))return h;}}return fallback;},
  get count(){return tiles.size;}
 };
}
