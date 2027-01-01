// ENLB v1. Local evaluation only, no raw imagery or remote requests.
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';
import {buildMasks} from './te2-masks.mjs';
import {buildSurvey} from './te2-survey.mjs';
import {sources,layers} from './regional-manifest-sources.mjs';
import {bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const size=1000,clamp=v=>Math.max(0,Math.min(1,v));
// The airport grade uses 120° in game.js. Cover the slightly rotated
// painted strip as well, without altering either physical surface.
function naturalFraction(heading){
 const angle=heading*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
 return (x,z)=>1-clamp((90-Math.abs(x*c+z*s))/35)*
  clamp((BJORLI_RUNWAY.lengthM/2+90-Math.abs(x*s-z*c))/55);
}
const grade=naturalFraction(120),strip=naturalFraction(BJORLI_RUNWAY.headingDeg);
export function protectGround(relief,masks){
 if(relief.length!==4*size*size||masks.length!==relief.length)throw Error('Incompatible M1 layers');
 const field=relief.slice();
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=4*(j*size+i),x=i-499.5,z=j-499.5;
  const earth=bjorliApronTerrainHeight(x,z,Math.min(grade(x,z),strip(x,z)));
  // Conservative union bound. A value of zero also covers invalid DEM support.
  const dry=clamp(1-(masks[k+2]+masks[k+3])/255);
  field[k+3]=Math.round(field[k+3]*earth*dry);
  if(!field[k+3])field.fill(128,k,k+3);
 }
 return field;
}

const inputs=[...layers.dtm1.files,...['bjorli-airfield-layout','bjorli-apron-height','bjorli-airfield-surfaces',
 'bjorli-vegetation-exclusions','m16-channel','m16-banks','m16-spine','m16-profile'].map(n=>'src/scenery/bjorli/'+n+'.js')];
export function buildPack(){
 const {height,relief}=buildSurvey(),masks=buildMasks(),field=protectGround(relief,masks);
 const heights=Buffer.alloc(height.length*2),area=[0,0,0,0];
 let valid=0,active=0,low=Infinity,high=-Infinity;
 for(let i=0;i<height.length;i++){
  const h=height[i];
  heights.writeUInt16LE(h,2*i);
  if(h!==65535){low=Math.min(low,h);high=Math.max(high,h);}
  if(relief[4*i+3])valid++;
  if(field[4*i+3])active++;
  for(let c=0;c<4;c++)area[c]+=masks[4*i+c];
 }
 const data={'height.u16le':heights,'relief.rgba':relief,'masks.rgba':masks,'survey.rgba':field};
 const manifest={
  version:1,site:'ENLB',distribution:'local review only',boundsEastSouthM:[-500,-500,500,500],
  grid:{size,firstCentreM:[-499.5,-499.5],stepM:1,row:'south',column:'east',originLatLon:[62.235,8.245278]},
  verticalDatum:null,surveyEpoch:null,heightDm:[low,high],heightVoid:65535,haloM:8,valid,active,
  masks:['woodland','grass or agriculture','river','access or buildings'],coverageM2:area.map(n=>Math.round(n/255)),
  relief:['east grade','south grade','local prominence m','validity'],
  encoding:'RGB = 128 + 127 × signed value. Survey alpha attenuates validity at water, grades and access.',
  providers:Object.fromEntries(['nhm','n50','nve','osm','dtm10'].map(k=>[k,sources[k]])),
  editions:Object.fromEntries(['dtm1','river','banks','exclusions'].map(k=>[k,layers[k].edition])),
  inputs:Object.fromEntries(inputs.map(p=>[p,sha(readFileSync(new URL('../'+p,import.meta.url)))])),
  files:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,{bytes:v.byteLength,sha256:sha(v)}]))
 };
 return {manifest,data};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const label=process.argv[2];
 if(!/^[\w-]+$/.test(label??''))throw Error('Usage: node scripts/te2-pack.mjs <new-label>');
 const {manifest,data}=buildPack(),dir='tmp/te2/'+label;
 mkdirSync('tmp/te2',{recursive:true});
 mkdirSync(dir);
 for(const [name,value] of Object.entries(data))writeFileSync(dir+'/'+name,value);
 const packed=deflateSync(data['survey.rgba'],{level:9});
 writeFileSync(dir+'/enlb-v1.bin',packed);
 writeFileSync(dir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
 console.log(dir,manifest.files,manifest.coverageM2,{active:manifest.active,packed:packed.length});
}
