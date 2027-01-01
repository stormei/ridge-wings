// Local ENLB evaluation. Build in the M2 reference frame before quantisation.
// DTM1 controls grade and prominence, OSM masks control land use and access.
// The engineered profiles below are plausible estimates, not surveyed depths.
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';
import {fieldProfile,roadProfile} from '../src/scenery/terrain/m84-profiles.js';
import {buildPack} from './te2-pack.mjs';
import {buildLandforms,noise} from './te2-landforms.mjs';
import {shapeBanks} from './te2-banks.mjs';
import {encodePages} from './te2-geometry.mjs';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {AIRFIELD_FRAME as club,bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {mappedMargins} from '../src/scenery/terrain/mapped-margins.js';
import {groundMargins} from '../src/scenery/terrain/ground-margins.js';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';
import {smoothstep,lerp,clamp} from '../src/scenery/terrain/terrain-math.js';

const n=1000,cells=n*n,origin=(n-1)/2;
const angle=runway.headingDeg*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
const ca=Math.cos(club.angle),sa=Math.sin(club.angle);
const hump=(d,r)=>1-smoothstep(Math.abs(d),0,r);

// Eight-connected distance truncated to the feature support. Use independent
// fields so farmland can end in a headland without cutting into an access road.
function clearance(d){
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=j*n+i;
  if(i)d[k]=Math.min(d[k],d[k-1]+1);
  if(j)d[k]=Math.min(d[k],d[k-n]+1,i?d[k-n-1]+Math.SQRT2:Infinity,i<n-1?d[k-n+1]+Math.SQRT2:Infinity);
 }
 for(let j=n-1;j>=0;j--)for(let i=n-1;i>=0;i--){
  const k=j*n+i;
  if(i<n-1)d[k]=Math.min(d[k],d[k+1]+1);
  if(j<n-1)d[k]=Math.min(d[k],d[k+n]+1,i?d[k+n-1]+Math.SQRT2:Infinity,i<n-1?d[k+n+1]+Math.SQRT2:Infinity);
 }
}

function margins(){
 // Reuse the same measured-in-metres distances as the material edge codes.
 const positions=new Float32Array(cells*3);
 for(let i=0;i<cells;i++){
  positions[3*i]=i%n-origin;
  positions[3*i+2]=Math.floor(i/n)-origin;
 }
 const spans=mappedMargins([{enlb:true,x:0,z:0,sx:1}],positions,true);
 return groundMargins(positions,n-1,spans,new Uint8Array(256*256*4));
}

// A shoulder above the surrounding soil, a shallow collector on its outside,
// then the shared drainage axis. Leave the apron crossing and thresholds open.
export function vergeProfile(along,across,reach,detail){
 const side=Math.sign(across),d=Math.abs(across);
 const end=Math.min(408-Math.abs(along),side<0?Math.max(252-along,along-402):408);
 const u=d-swaleCentre(along,side);
 const shoulder=(.155+.052*reach)*hump(d-12.75-.38*detail,2.25);
 const collector=.135*hump(d-17-.6*reach,2.5);
 const floor=1-smoothstep(Math.abs(u),.62+.19*detail,3.8+.47*reach);
 const outer=hump(u-4.75-.65*reach,3.75);
 const inner=hump(u+4,3.25);
 const rubble=noise(along/4.7,across/3.4);
 const rim=(.39+.17*reach+.09*detail)*outer+(.19+.09*detail)*inner;
 const hollow=(.78+.09*reach+.07*detail)*floor;
 return smoothstep(end,0,21)*(shoulder-collector+rim-hollow+.07*reach+.047*rubble);
}

export function reconstruct({height,relief,masks},offsets){
 if(height?.length!==cells||relief?.length!==4*cells||masks?.length!==4*cells||offsets?.length!==cells)
  throw Error('Expected ENLB metre grids');
 const {road,access}=margins();
 const safe=new Float32Array(cells),field=new Float32Array(cells);
 for(let i=0;i<cells;i++){
  const k=i*4,x=i%n-origin,z=Math.floor(i/n)-origin;
  const dx=x-club.x,dz=z-club.z;
  const u=ca*dx-sa*dz,v=sa*dx+ca*dz;
  const landing=u>=0&&u<=350&&Math.abs(v-42)<=25;
  const wet=masks[k+2]||channelAt(x,z)?.bank>-14;
  if(!landing&&!wet&&!masks[k]&&!masks[k+3]&&height[i]!==65535&&relief[k+3]&&
     bjorliApronTerrainHeight(x,z,1)===1&&access[i]>0)safe[i]=12;
  if(masks[k+1]===255)field[i]=16;
 }
 clearance(safe);clearance(field);
 const result=offsets.slice();
 for(let i=0;i<cells;i++){
  if(safe[i]<=2)continue;
  const k=i*4,x=i%n-origin,z=Math.floor(i/n)-origin;
  const dx=x-runway.centerX,dz=z-runway.centerZ;
  const along=dx*s-dz*c,across=-dx*c-dz*s;
  const reach=noise(along/28,across/20),detail=noise(along/8.3,across/6.7);
  const grade=Math.hypot(relief[k]-128,relief[k+1]-128)/127;
  const prominence=(relief[k+2]-128)/127;
  const turf=1-smoothstep(Math.max(Math.abs(across)-34,Math.abs(along)-408),0,10);
  const passage=1-smoothstep(road[i],9,13);
  let target=offsets[i];
  if(field[i]){
   const farm=fieldProfile(along,across,field[i],reach,detail,grade,prominence,noise);
   target+=farm*smoothstep(Math.max(Math.abs(across)-48,Math.abs(along)-425),0,10);
  }
  if(passage)target=lerp(target,roadProfile(road[i],reach,detail,grade,prominence),passage);
  if(turf){
   const end=Math.min(408-Math.abs(along),across<0?Math.max(252-along,along-402):408);
   const strength=smoothstep(end,0,12)*smoothstep(Math.abs(across),9,12);
   target=lerp(target,vergeProfile(along,across,reach,detail),turf*strength);
  }
  const w=smoothstep(safe[i],2,5)*smoothstep(Math.max(Math.abs(across)-9,Math.abs(along)-428),0,2);
  result[i]=lerp(offsets[i],clamp(target,-1.05,.9),w);
 }
 return result;
}

export function bakeLandscape(){
 const {manifest,data}=buildPack();
 const height=new Uint16Array(cells);
 for(let i=0;i<cells;i++)height[i]=data['height.u16le'].readUInt16LE(i*2);
 const inputs={height,relief:data['relief.rgba'],masks:data['masks.rgba']};
 const prior=shapeBanks(inputs,buildLandforms(inputs));
 const offsets=reconstruct(inputs,prior),pages=encodePages(offsets),packed=deflateSync(pages,{level:9});
 const geometry={version:'m84',units:'signed cm LE relative to carved mesh',bytes:pages.length,
  compressedBytes:packed.length,sha256:createHash('sha256').update(pages).digest('hex')};
 return {manifest:{...manifest,geometry},inputs,prior,offsets,packed};
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
 const label=process.argv[2];
 if(!/^[\w-]+$/.test(label??''))throw Error('Usage: node scripts/m84-geometry.mjs <new-label>');
 const dir='tmp/m84/'+label;
 const {manifest,packed}=bakeLandscape();
 mkdirSync('tmp/m84',{recursive:true});
 mkdirSync(dir);
 writeFileSync(dir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
 writeFileSync(dir+'/enlb-geometry-m84.bin',packed);
 console.log(dir,manifest.geometry);
}
