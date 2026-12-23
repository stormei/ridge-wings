import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

// Inspect clear strips on both sides of the yaw string, avoiding the panel,
// hills and nearby islands. Brightness should fall smoothly into the sea.
function horizonProfile(png,name){
 const {width,height,channels,out}=decodeRgbPng(png);
 assert.deepEqual([width,height],[1440,900]);
 const end={low:337,molde:345,sea:362,high:385}[name];
 let previous,step=0,brightening=0,minimum=255;
 for(let y=305;y<end;y++){
  let sum=0;
  for(const left of [300,915])for(let x=left;x<left+225;x++){
   const i=(y*width+x)*channels;
   sum+=.25*(out[i]+2*out[i+1]+out[i+2]);
  }
  const value=sum/450;
  if(previous!==undefined)step=Math.max(step,Math.abs(value-previous));
  minimum=Math.min(minimum,value);
  brightening=Math.max(brightening,value-minimum);
  previous=value;
 }
 assert.ok(minimum>80&&minimum<240,'Expected a daylight horizon');
 return {step,brightening};
}

const label=process.argv[2],dir='tmp/sea-blend/'+label;
assert.match(label,/^[a-z0-9-]+$/);
mkdirSync('tmp/sea-blend',{recursive:true});
mkdirSync(dir);
const server=await createServer({logLevel:'error',server:{hmr:false,watch:null,host:'127.0.0.1',port:4296}});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
 // AS 33 Me Molde arrival and three views towards the Norwegian Sea.
 for(const mode of ['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text()))errors.push(m.text().slice(-500));
  });
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+(mode==='explorer'?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:120000});
  if(mode==='explorer')await page.keyboard.press('h');
  for(const [name,x,z,msl,heading] of [
   ['molde',-50366,-56467,1066,308.54],['sea',-85300,-60500,2000,313],
   ['low',-85300,-60500,300,313],['high',-85300,-60500,3700,313]
  ]){
   const row=reviewPose({x,z,agl:msl-583,heading,pitch:-7,view:mode==='flight'?'cockpit':'landscape'},{frame,elevationMsl:()=>583});
   await page.evaluate(row=>{
    const t=document.querySelector('#game').flightViewTrack;
    t.place??=t.load;t.load=()=>t.place([row]);t.load();
   },row);
   await page.waitForTimeout(name==='molde'?15000:name==='sea'?10000:1500);
   await page.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity();
    const forest=JSON.parse(c.dataset.vegetationStats||'{}');
    return !s.loadingRings&&!s.blends&&!s.pending&&!forest.pending&&!forest.regionalForest?.pending;
   },null,{timeout:120000});
   await page.waitForTimeout(2000);
   const stats=await page.evaluate(async n=>{
    const d=document.querySelector('#game').dataset,times=[];
    let last;
    for(let i=0;i<n+30;i++){
      const t=await new Promise(requestAnimationFrame);
      if(i>=30)times.push(t-last);
      last=t;
    }
    times.sort((a,b)=>a-b);
    return {renderer:d.renderer,profile:d.atmosphereProfile,resolution:d.cloudResolution,taa:d.sceneryTaa,median:times[Math.floor(n*.5)],p95:times[Math.floor(n*.95)]};
   },name==='sea'||name==='molde'?240:60);
   const path=dir+'/'+name+'-'+mode;
   const profile=horizonProfile(await page.screenshot({path:path+'.png'}),name);
   console.log(name,mode,browser.version(),stats,profile,errors.slice(0,2));
   writeFileSync(path+'.json',JSON.stringify({row,stats,profile,browser:browser.version()},null,2));
   assert.equal(stats.renderer,'webgpu');
   assert.equal(stats.taa,'reproject');
   assert.deepEqual(errors,[]);
   assert.ok(profile.step<1.5&&profile.brightening<2,'Abrupt edge or bright stripe at the marine horizon');
  }
  await page.close();
 }
}finally{await browser?.close();await server.close();}
