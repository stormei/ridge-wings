// Frame readback stalls the GPU. Run separately from the M36 timing survey.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';

const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const scale=process.argv.includes('--hidpi')?2:1;
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:4291,hmr:false,watch:null},
 plugins:[{name:'horizon-readback',transform(source,id){
  if(!id.endsWith('/src/app/game.js'))return;
  // Capture before the browser presents and clears the WebGPU canvas.
  const draw='environment.render(wallDt);';
  assert.ok(source.includes(draw));
  return source.replace(draw,draw+'canvas.sampleHorizon?.(camera);');
 }}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const mode of ['explorer','cockpit']){
  const page=await browser.newPage({viewport:{width:1440/scale,height:900/scale},deviceScaleFactor:scale});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text()))errors.push(m.text().slice(-500));
  });
  const explorer=mode==='explorer';
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+
   (explorer?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:120000});
  if(explorer)await page.keyboard.press('h');
  const row=reviewPose({x:-24648,z:-26160,agl:1417,heading:331,pitch:-7,view:explorer?'landscape':'cockpit'},
   {frame,elevationMsl:()=>583});
  await page.evaluate(row=>{
   const t=document.querySelector('#game').flightViewTrack;
   t.load([row]);
   // Keep the Explorer controller from replacing the moving inspection track.
   t.place=t.load;t.load=()=>{};
  },row);
  await page.waitForTimeout(12000);
  await page.waitForFunction(()=>{
   const s=document.querySelector('#game').readTerrainActivity();
   return !s.loadingRings&&!s.blends&&!s.pending;
  },null,{timeout:120000});
  for(const moving of [false,true]){
   const result=await page.evaluate(async({row,moving})=>{
    const canvas=document.querySelector('#game'),track=canvas.flightViewTrack;
    const strip=document.createElement('canvas');
    strip.width=1440;strip.height=80;
    const ctx=strip.getContext('2d',{willReadFrequently:true});
    const frames=[],positions=[];
    for(let i=0;i<30;i++)await new Promise(requestAnimationFrame);
    const poses=Array.from({length:32},(_,n)=>{
     const p=row.slice();
     if(moving)for(const i of [0,7]){p[i]-=.364*n;p[i+2]-=.656*n;}
     return p;
    });
    track.place(poses);track.play();
    await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Missing horizon frames')),15000);
     canvas.sampleHorizon=camera=>{
      const d=canvas.dataset;
      if(d.renderer!=='webgpu'||d.sceneryTaa!=='reproject'||canvas.width!==1440||canvas.height!==900){
       reject(Error('Expected a warm 1440 × 900 WebGPU landscape'));return;
      }
      positions.push(camera.position.x);
      ctx.drawImage(canvas,0,330,1440,80,0,0,1440,80);
      const rgba=ctx.getImageData(0,0,1440,80).data;
      // Sample the two windows clear of the canopy frame and yaw string.
      const grey=new Uint8Array(600*80);
      let n=0;
      for(let y=0;y<80;y++)for(const [left,right] of [[220,525],[915,1210]])for(let x=left;x<right;x++){
       const i=(1440*y+x)*4;
       grey[n++]=(rgba[i]+2*rgba[i+1]+rgba[i+2])>>2;
      }
      frames.push(grey);
      if(frames.length===poses.length){delete canvas.sampleHorizon;clearTimeout(timer);resolve();}
     };
    });
    function changed(lag){
     let count=0;
     for(let i=lag;i<frames.length;i++)for(let p=0;p<frames[i].length;p++){
      if(Math.abs(frames[i][p]-frames[i-lag][p])>=8)count++;
     }
     return count/(frames.length-lag);
    }
    return {one:changed(1),four:changed(4),travel:positions[0]-positions.at(-1),
     contrast:Math.max(...frames[0])-Math.min(...frames[0]),fsr:canvas.dataset.sceneryFsr};
   },{row,moving});
   console.log(browser.version(),mode,moving?'moving':'still',result);
   assert.deepEqual(errors,[]);
   assert.equal(result.fsr,scale===2?'easu+rcas':'off');
   assert.ok(result.contrast>25&&Math.abs(result.travel-(moving ? .364*31 : 0))<.01);
   // Every fourth frame has the same TAA phase. Genuine motion and
   // cloud evolution can change more pixels over that longer interval.
   assert.ok(result.one<35&&result.one-result.four<15,'Repeated landscape shimmer');
  }
  await page.close();
 }
}finally{await browser?.close();await server.close();}
