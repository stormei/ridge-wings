// Run in the project root. Pass a directory for matched paused M19–21 stills.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4e6}).trim();
const aircraft=s=>s.split('\n').filter(line=>/^ as33:|^AIRCRAFTS.as33me=/.test(line));
const shader='src/rendering/babylon/bjorli-ground.js';
// Inline the archived dependencies too, so changing cliff-geology cannot
// silently change both sides of the test.
function archived(rev,path){
 const src=git('show',rev+':'+path).replace(/from '(\.\/[^']+)'/g,
   (_,file)=>"from '"+archived(rev,join(path,'..',file))+"'");
 return 'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
}
const current=await import('../'+shader);
for(const [version,ref] of [['19','f27b6fc'],['20','979e38f']]){
 assert.equal(git('diff','--name-only',ref,'--','aircraft/as33','aircraft/as33-me',
  'public/jsbsim-data','src/rendering/babylon/as33*','src/aircraft/as33*',
  'src/scenery/terrain/terrain-physics.js','src/simulation/bjorli-terrain.js'),'');
 const prior=aircraft(git('show',ref+':src/app/game.js'));
 assert.equal(prior.length,2);
 assert.deepEqual(aircraft(readFileSync('src/app/game.js','utf8')),prior);
 const original=await import(archived(ref,shader));
 globalThis.location={search:'?scenery21=0'+(version==='19'?'&scenery20=0':'')};
 const fallback=await import('../'+shader+'?fallback='+version);
 delete globalThis.location;
 for(const field of ['groundFunctions','groundWGSL'])
  assert.equal(fallback[field]===original[field],true,'M'+version+' fallback mismatch '+field);
 assert.ok(current.groundWGSL!==original.groundWGSL,'M21 unchanged');
 assert.deepEqual(current.groundMaps,original.groundMaps);
 console.log('AS 33 sources, flight data, standard shader fallback and sampler list match',ref);
}

// Fixed normalized rectangles from M20 reference faces. Avoid sky and
// lowlands. RGB spread and local contrast are descriptive, not quality gates.
const walls={crest:[.08,.18,.8,.76],trollveggen:[.26,.32,.53,.58],
 romsdalen:[.015,.33,.26,.59],eikesdal:[.2,.08,.65,.45]};
function measure(dir,version,key){
 const name=join(dir,version+'-'+key);
 const meta=JSON.parse(readFileSync(name+'.json','utf8'));
 assert.equal(meta.version,version);
 assert.equal(meta.key,key);
 assert.equal(meta.renderer,'webgpu');
 assert.deepEqual(meta.errors,[]);
 assert.equal(meta.settled,true,'Unsettled '+name);
 for(const queue of ['active','pending','heightRequests','heightUpdates','loadingRings','blends'])
  assert.equal(meta.terrain[queue],0,name+' '+queue);
 const {out,width,height,channels}=decodeRgbPng(readFileSync(name+'.png'));
 assert.deepEqual([width,height],[meta.viewport.width,meta.viewport.height]);
 const luma=new Float32Array(width*height);
 const [left,top,right,bottom]=walls[key]??[0,0,1,1];
 let n=0,spread=0,sum=0,sq=0,blue=0;
 for(let i=0;i<luma.length;i++){
  const j=channels*i,r=out[j],g=out[j+1],b=out[j+2];
  const y=luma[i]=.2126*r+.7152*g+.0722*b;
  const u=i%width/width,v=Math.floor(i/width)/height;
  if(u<left||u>=right||v<top||v>=bottom)continue;
  n++;sum+=y;sq+=y*y;blue+=b-r;spread+=Math.max(r,g,b)-Math.min(r,g,b);
 }
 const mean=sum/n;
 assert.ok(mean>1&&mean<254&&sq/n-mean**2>1,'Empty frame '+name);
 return {meta,luma,blue:blue/n,spread:spread/n,mean,contrast:Math.sqrt(sq/n-mean**2),failed:meta.terrain.failed};
}
function compare(dir){
 const files=readdirSync(dir);
 const keys=v=>files.filter(f=>f.startsWith(v+'-')&&f.endsWith('.png')).map(f=>f.slice(3,-4)).sort();
 const list=keys('19');
 assert.ok(list.length>0);
 for(const v of ['20','21'])assert.deepEqual(keys(v),list,'Incomplete M'+v);
 const round=x=>+x.toFixed(2);
 for(const key of list){
  const frames=['19','20','21'].map(v=>measure(dir,v,key));
  const candidate=frames[2];
  const alpine=JSON.parse(candidate.meta.alpine);
  assert.ok(alpine.resident<=12,key+' alpine cache');
  if(key!=='valley')assert.ok(alpine.loads>0&&alpine.resident>0,key+' alpine loads');
  assert.equal(alpine.bytes,alpine.resident*801*801*2);
  assert.equal(alpine.failed,0,key+' missed alpine requests');
  if(['crest','trollveggen'].includes(key)){
   for(const f of frames.slice(1))
    assert.deepEqual(JSON.parse(f.meta.cliff),{loads:2,failed:0,bytes:11464000});
  }
  for(const f of frames.slice(0,2))
   for(const k of ['pose','time','wind','viewport','browser','cpu','lods','atmosphere','scans','format'])
    assert.deepEqual(f.meta[k],candidate.meta[k],'Unmatched '+key+' '+k);
  const mae=frames.slice(0,2).map(f=>round(f.luma.reduce((s,y,i)=>s+Math.abs(y-candidate.luma[i]),0)/f.luma.length));
  const values=k=>frames.map(f=>round(f[k]));
  console.log(JSON.stringify({key,area:walls[key]?'wall':'frame',failed:values('failed'),mean:values('mean'),
   blueMinusRed:values('blue'),spread:values('spread'),contrast:values('contrast'),mae}));
 }
}
if(process.argv[2])compare(process.argv[2]);
