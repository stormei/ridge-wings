// Run from repo root. A directory argument adds paused Chrome captures.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4e6}).trim();
const baseline='f865cba';
assert.equal(git('diff','--name-only',baseline,'--','aircraft/as33','aircraft/as33-me',
 'public/jsbsim-data','src/rendering/babylon/as33*','src/aircraft/as33*'),'');
const aircraft=s=>s.split('\n').filter(line=>/^ as33:|^AIRCRAFTS.as33me=/.test(line));
const before=aircraft(git('show',baseline+':src/app/game.js'));
assert.equal(before.length,2);
assert.deepEqual(aircraft(readFileSync('src/app/game.js','utf8')),before);
console.log('Frozen AS 33 sources and JSBSim files match',baseline);

// A 95 km visibility setting must still encode a 5% green contrast at
// sea level even when using the previous aircraft-relative shader.
globalThis.location={search:'?location=bjorli&scenery19=0'};
const {aerialShader,aerosolPerKm}=await import('../src/rendering/babylon/aerial-perspective.js');
const {atmosphere}=await import('../src/rendering/babylon/takram.js');
const green=atmosphere.rayleighScattering.y+aerosolPerKm(1.4/95000);
assert.ok(Math.abs(Math.exp(-95*green)-.05)<1e-8);
for(const cinematic of [false,true]){
 const old=aerialShader(cinematic);
 assert.equal(old,aerialShader(cinematic,false));
 assert.notEqual(old,aerialShader(cinematic,true));
}
console.log('Visibility calibration and aerial fallback passed');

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
 return {width,height,luma,mean,sd:Math.sqrt(sum2/pixels-mean**2),high:100*high/pixels,low:100*low/pixels};
}
function compare(dir){
 const files=readdirSync(dir);
 const keys=version=>files.filter(f=>f.startsWith(version+'-')&&f.endsWith('.png')).map(f=>f.slice(3,-4)).sort();
 const pairs=keys('18');
 assert.ok(pairs.length,'Missing M18 frames');
 assert.deepEqual(pairs,keys('19'),'Missing counterpart');
 const round=x=>+x.toFixed(3);
 for(const key of pairs){
  const versions=['18','19'];
  const [old,current]=versions.map(version=>{
   const json=JSON.parse(readFileSync(join(dir,version+'-'+key+'.json'),'utf8'));
   assert.equal(json.version,version);
   assert.equal(json.key,key);
   assert.equal(json.renderer,'webgpu');
   assert.deepEqual(json.errors,[]);
   assert.equal(json.settled,true,'Unsettled '+version+' '+key);
   return json;
  });
  for(const k of ['pose','time','wind','viewport','browser','cpu','lods']){
   assert.deepEqual(old[k],current[k],'Unmatched '+key+' '+k);
  }
  const [a,b]=versions.map(version=>sample(readFileSync(join(dir,version+'-'+key+'.png'))));
  assert.deepEqual([a.width,a.height],[b.width,b.height]);
  assert.deepEqual([a.width,a.height],[current.viewport.width,current.viewport.height]);
  const mae=a.luma.reduce((n,y,i)=>n+Math.abs(y-b.luma[i]),0)/a.luma.length;
  const change=k=>[round(a[k]),round(b[k])];
  console.log(JSON.stringify({key,time:current.time,failures:[old.terrain.failed,current.terrain.failed],width:a.width,height:a.height,mean:change('mean'),sd:change('sd'),
   lowPct:change('low'),highPct:change('high'),mae:round(mae)}));
 }
}
if(process.argv[2])compare(process.argv[2]);
