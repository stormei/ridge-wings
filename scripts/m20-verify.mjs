// Run from repo root. A directory argument adds paused Chrome captures.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4e6}).trim();
const baseline='f27b6fc';
assert.equal(git('diff','--name-only',baseline,'--','aircraft/as33','aircraft/as33-me',
 'public/jsbsim-data','src/rendering/babylon/as33*','src/aircraft/as33*', 'public/terrain/trollveggen',
 'src/scenery/terrain/terrain-grid-source.js','src/scenery/terrain/terrain-physics.js','src/simulation/bjorli-terrain.js'),'');
const aircraft=s=>s.split('\n').filter(line=>/^ as33:|^AIRCRAFTS.as33me=/.test(line));
const before=aircraft(git('show',baseline+':src/app/game.js'));
assert.equal(before.length,2);
assert.deepEqual(aircraft(readFileSync('src/app/game.js','utf8')),before);
console.log('Frozen AS 33 sources and JSBSim files match',baseline);

// Compare expanded shader sources at standard quality. Resolve the archived
// generator's local imports against the shared, unchanged dependencies.
const moduleName='src/rendering/babylon/bjorli-ground.js';
const baseURL=new URL('../'+moduleName,import.meta.url);
const archived=git('show',baseline+':'+moduleName).replace(/from '(\.\/[^']+)'/g,
 (_,path)=>"from '"+new URL(path,baseURL).href+"'");
globalThis.location={search:'?scenery20=0'};
const prior=await import('data:text/javascript;base64,'+Buffer.from(archived).toString('base64'));
const fallback=await import(baseURL.href+'?m20=off');
delete globalThis.location;
const current=await import(baseURL.href+'?m20=on');
for(const key of ['groundFunctions','groundWGSL']){
 assert(fallback[key]===prior[key],key+' differs from M19 when switched off');
 assert(current[key]!==prior[key],key+' unchanged in M20');
}
assert.deepEqual(current.groundMaps,prior.groundMaps);
console.log('Standard fallback shader and ground sampler list match',baseline);

function sample(png){
 const {out,width,height,channels}=decodeRgbPng(png);
 const pixels=width*height;
 const luma=new Float32Array(pixels);
 let sum=0,sum2=0,high=0,low=0;
 for(let i=0,j=0;i<pixels;i++,j+=channels){
  const y=.2126*out[j]+.7152*out[j+1]+.0722*out[j+2];
  luma[i]=y;sum+=y;sum2+=y*y;
  if(y>252)high++;
  if(y<3)low++;
 }
 const mean=sum/pixels;
 // Average absolute four-neighbour Laplacian on the central half of
 // the frame. This detects changes in fine contrast, including aliasing.
 let energy=0,count=0;
 for(let y=Math.ceil(height/4);y<3*height/4;y++)
  for(let x=Math.ceil(width/4);x<3*width/4;x++){
   const j=y*width+x;
   energy+=Math.abs(4*luma[j]-luma[j+1]-luma[j-1]-luma[j-width]-luma[j+width]);count++;
  }
 return {width,height,luma,mean,laplacian:energy/count,sd:Math.sqrt(sum2/pixels-mean**2),high:100*high/pixels,low:100*low/pixels};
}
function compare(dir){
 const files=readdirSync(dir);
 const keys=version=>files.filter(f=>f.startsWith(version+'-')&&f.endsWith('.png')).map(f=>f.slice(3,-4)).sort();
 const pairs=keys('19');
 assert.ok(pairs.length,'Missing M19 frames');
 assert.deepEqual(pairs,keys('20'),'Missing counterpart');
 const round=x=>+x.toFixed(3);
 for(const key of pairs){
  const versions=['19','20'];
  const [old,current]=versions.map(version=>{
   const json=JSON.parse(readFileSync(join(dir,version+'-'+key+'.json'),'utf8'));
   assert.equal(json.version,version);
   assert.equal(json.key,key);
   assert.equal(json.renderer,'webgpu');
   assert.deepEqual(json.errors,[]);
   assert.equal(json.settled,true,'Unsettled '+version+' '+key);
   return json;
  });
  for(const k of ['pose','time','wind','viewport','browser','cpu','lods','atmosphere','scans','format']){
   assert.deepEqual(old[k],current[k],'Unmatched '+key+' '+k);
  }
  if(key==='crest'||key==='trollveggen')assert.deepEqual(JSON.parse(current.cliff),{loads:2,failed:0,bytes:11464000});
  const [a,b]=versions.map(version=>sample(readFileSync(join(dir,version+'-'+key+'.png'))));
  assert.deepEqual([a.width,a.height],[b.width,b.height]);
  assert.deepEqual([a.width,a.height],[current.viewport.width,current.viewport.height]);
  const mae=a.luma.reduce((n,y,i)=>n+Math.abs(y-b.luma[i]),0)/a.luma.length;
  const change=k=>[round(a[k]),round(b[k])];
  console.log(JSON.stringify({key,time:current.time,failures:[old.terrain.failed,current.terrain.failed],width:a.width,height:a.height,mean:change('mean'),sd:change('sd'),
   laplacian:change('laplacian'),lowPct:change('low'),highPct:change('high'),mae:round(mae)}));
 }
}
if(process.argv[2])compare(process.argv[2]);
