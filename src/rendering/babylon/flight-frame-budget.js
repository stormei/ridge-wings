import {createFlightLoad} from './flight-load.js';
import {createWorldScheduler} from '../../scenery/world-scheduler.js';
// Reserve a render for a completed ground update before the visible mesh
// and its image change together. The renderer calls finish after submission,
// so a released job runs between frames, never in the middle of a draw.
export function createFlightFrameBudget(canvas,{
 enabled=true,adaptive=false,now=()=>performance.now(),page=globalThis.document,
 frameLimit=3,timeLimit=75,softLimit=14,terrainUploads='adaptive'
}={}){
 if(!['off','eager'].includes(terrainUploads))terrainUploads='adaptive';
 const stats={enabled,terrainUploads,hiddenPressure:0,hiddenReduced:0,terrain:0,obsoleteTerrain:0,deferredTerrain:0,spreadTerrain:0,peakReservations:0,deferredCabin:0,deferredOutdoor:0,
  deferredShadows:0,peaks:0,overlap:0,deadline:0,maxWaitFrames:0,gpuMs:0,gpuSamples:0,gpuDeferrals:0,
  cabin:0,outdoor:0,continuations:0,seedOverlap:0,mirrorOverlap:0,maxProbeWait:0};
 const world=enabled?createWorldScheduler(now):null;
 if(world)stats.world=world.stats;
 const load=enabled&&adaptive?createFlightLoad(softLimit):null;
 if(load)stats.adaptive=load.stats;
 let worldStart;
 function beginWorld(stamp,position,motion){
  if(!world||disposed)return;
  if(!active){active=true;page?.addEventListener('visibilitychange',visibility);}
  if(load)worldStart=now();
  world.begin(stamp,position,motion,over||gpuBusy||stats.pacingPressure||uploads>0||load?.stats.level===2,
   load?.stats.worldMs);
 }
 const queue=[];
 let arrivalWait=0,lastStart,pressure=0;
 stats.pacingFrames=0;
 stats.pacingPressure=false;
 Object.assign(stats,{arrivalSteps:0,arrivalDeferred:0,arrivalDeadline:0});
 let active=false,disposed=false,frame=0,start=0,uploads=0,renderedUploads=0,over=false,busy=false;
 let pendingGpu=null,collecting=false;
 let gpuBusy=false,lastGpuFrame=-Infinity,optional=false;
 let cabinWait=0,outdoorWait=0,lastShadowDelay=-2,lastMirror=-2;
 let previousCpuMs=0;
 let priorView,x,y,z;
 let blockedRun=0,mirrorRun=0,capturing=false;
 let waterTurn=-1;
 let predictedWater=-1;

 function release(job,expired){
  clearTimeout(job.timer);
  if(job.obsolete?.()){stats.obsoleteTerrain++;job.resolve();return;}
  if(expired)stats.deadline++;
  stats.maxWaitFrames=Math.max(stats.maxWaitFrames,frame-job.at);
  if(!disposed)uploads++;
  job.resolve();
 }
 function flush(){
  while(queue.length)release(queue.shift(),false);
 }
 function visibility(){
  if(page.hidden){
   load?.reset();worldStart=undefined;
   pendingGpu=null;lastGpuFrame=-Infinity;gpuBusy=false;
   flush();
  }
 }
 function terrain(zoom,force,obsolete){
  if(!enabled||disposed)return null;
  if(!active){
   active=true;
   page?.addEventListener('visibilitychange',visibility);
  }
  stats.terrain++;
  // Close rings affect the runway and the next ground query. They always
  // win over a probe. Departure does not depend on the render loop either.
  if(force||zoom>=16||page?.hidden||(!uploads&&!queue.length&&!over&&frame!==predictedWater)){
   uploads++;
   return null;
  }
  stats.deferredTerrain++;
  return new Promise(resolve=>{
   const job={at:frame,resolve,obsolete};
   queue.push(job);
   // Also bound the wait if RAF is paused, throttled or detached.
   job.timer=setTimeout(()=>{
    const i=queue.indexOf(job);
    if(i!==-1)release(queue.splice(i,1)[0],true);
   },timeLimit);
  });
 }
 function begin(camera){
  if(!active)return;
  // Switching aircraft passes or teleporting rebinds a large visible
  // set. Reserve that submission before considering speculative uploads
  // or warm probe refreshes. Cold probes and deadlines still win.
  if(camera){
   const p=camera.position,seat=camera.near<.05;
   if(priorView!==undefined&&(seat!==priorView||
      (p.x-x)**2+(p.y-y)**2+(p.z-z)**2>100**2)){
    busy=true;
    stats.transitions=(stats.transitions??0)+1;
   }
   priorView=seat;
   x=p.x;y=p.y;z=p.z;
  }
  start=now();
  // Submission time alone misses simulation and browser scheduling delays.
  // Ignore suspension gaps. Require repeated misses and drain gradually.
  const gap=start-lastStart;
  lastStart=start;
  if(page?.hidden||!(gap>0&&gap<150))pressure=0;
  else pressure=Math.max(0,Math.min(8,pressure+(gap>softLimit*1.6?2:-1)));
  if(!pressure)stats.pacingPressure=false;
  else if(pressure>=5)stats.pacingPressure=true;
  if(stats.pacingPressure)stats.pacingFrames++;
  // Wait several submissions for all asynchronous pass readbacks.
  // Never stall the flight on a timestamp or reuse a stale measurement.
  if(pendingGpu&&frame-pendingGpu.at>=8){
   const ms=pendingGpu.counter.current/1e6;
   const fresh=pendingGpu.count===undefined||pendingGpu.counter.count>pendingGpu.count;
   if(fresh&&Number.isFinite(ms)&&ms>=.005){
    stats.gpuMs=Math.round(ms*100)/100;
    stats.gpuSamples++;lastGpuFrame=frame;
   }
   pendingGpu=null;
  }
  gpuBusy=frame-lastGpuFrame<120&&stats.gpuMs>softLimit;
  optional=false;
  capturing=false;
 }
 // The adapter can report zero across the upload and render encoders.
 // Instead sample render passes after target allocation. Babylon rolls
 // targets without dedicated timers into the main pass counter. This
 // measures pressure, not the exact frame time. Leave profilers alone.
 function sampleGpu(engine){
  if(!active||frame%(load?105:45)!==15||pendingGpu||engine.enableGPUTimingMeasurements||!engine.getCaps().timerQuery)return;
  engine.enableGPUTimingMeasurements=true;
  collecting=engine.enableGPUTimingMeasurements;
  const counter=engine.gpuTimeInFrameForMainPass?.counter;
  if(collecting&&counter)pendingGpu={counter,count:counter.count,at:frame};
 }
 function endSample(engine){
  if(!collecting)return;
  engine.enableGPUTimingMeasurements=false;
  collecting=false;
 }
 function deferMovingShadows(){
  // Only movement within both cascades' spare coverage can be deferred.
  // The next frame gets priority even if a second upload is pending.
  if(!active||frame-lastShadowDelay<=1)return false;
  if(!uploads&&cabinWait<2&&outdoorWait<2&&frame!==waterTurn)return false;
  lastShadowDelay=frame;
  stats.deferredShadows++;
  return true;
 }
 function shadows(changed){
  if(active&&changed)busy=true;
 }
 function captures(wantCabin,wantOutdoor,continuing,initialCabin,initialOutdoor,mirror=false){
  if(!active)return {cabin:wantCabin,outdoor:wantOutdoor};
  // A continuation is one outdoor request, even when it only convolves
  // a GGX band. A denied stage retains the previous published textures.
  const seedCabin=wantCabin&&initialCabin,seedOutdoor=wantOutdoor&&initialOutdoor;
  const blocked=busy||uploads>0;
  blockedRun=blocked?blockedRun+1:0;
  mirrorRun=mirror?mirrorRun+1:0;
  const afterMirror=lastMirror===frame-1;
  if(mirror)lastMirror=frame;
  const pressure=(over||gpuBusy||stats.pacingPressure||world?.full||load?.stats.level===2)&&!afterMirror;
  let cabin=seedCabin,outdoor=seedOutdoor;
  if(!cabin&&!outdoor){
   // A single queue for both probes. Even at simultaneous deadlines
   // grant only one, then the older request wins the following frame.
   // Prefer a free frame to one already rendering the motor mirror.
   // In a mirror / shadow / mirror sequence the next slot is often
   // free. Only force on a sustained conflict, or after two windows
   // of alternating demands. Never pause the mirror or a close upload.
   const free=!blocked&&!mirror&&frame!==waterTurn;
   const saturated=blockedRun>frameLimit||(!blocked&&mirrorRun>frameLimit);
   const deadline=saturated?frameLimit:2*frameLimit;
   const readyCabin=wantCabin&&(cabinWait>=deadline||(free&&(cabinWait>0||!pressure)));
   const readyOutdoor=wantOutdoor&&(outdoorWait>=deadline||(free&&(continuing||outdoorWait>0||!pressure)));
   cabin=readyCabin&&(!readyOutdoor||cabinWait>=outdoorWait);
   outdoor=readyOutdoor&&!cabin;
   if(free&&pressure&&gpuBusy&&!over&&((wantCabin&&!cabinWait)||(wantOutdoor&&!continuing&&!outdoorWait)))stats.gpuDeferrals++;
  }
  if(cabin||outdoor){
   stats.maxProbeWait=Math.max(stats.maxProbeWait,cabin?cabinWait:outdoorWait);
   if(cabin)stats.cabin++;
   if(outdoor){
    if(continuing)stats.continuations++;
    else stats.outdoor++;
   }
   if(mirror)stats.mirrorOverlap++;
   if(blocked||(cabin&&outdoor)){
    stats.overlap++;
    if(seedCabin||seedOutdoor)stats.seedOverlap++;
   }
  }
  if(wantCabin&&!cabin){cabinWait++;stats.deferredCabin++;}
  else cabinWait=0;
  if(wantOutdoor&&!outdoor){outdoorWait++;stats.deferredOutdoor++;}
  else outdoorWait=0;
  capturing=cabin||outdoor||mirror;
  optional=capturing||blocked;
  return {cabin,outdoor};
 }
 // A water capture also occupies the GPU. Leave visible uploads alone
 // and let the existing arrival deadline bound optional preparation.
 function waterCapture(){
  if(active)capturing=optional=true;
  if(frame===predictedWater){
   stats.predictionHits++;
   if(uploads)stats.predictionUploads++;
  }
 }
 // A warm mirror can predict its next check before finish releases
 // prepared terrain. Give it at most one submission, with the existing
 // FIFO, camera, probe and near-tile deadlines still taking priority.
 function reserveWater(){
  if(!active||disposed||page?.hidden||frame<=waterTurn)return;
  if(!stats.waterReservations)Object.assign(stats,{waterReservations:0,predictionHits:0,predictionUploads:0});
  stats.waterReservations++;
  predictedWater=waterTurn=frame+1;
 }
 // The mirror can yield only when its previous image is still usable.
 // Give it one slot on the next frame, before optional probe refreshes
 // and moving shadows. Cold images, hard deadlines and terrain still win.
 function yieldWater(){
  if(!active||disposed||frame<=waterTurn)return;
  waterTurn=frame+1;
  stats.waterYields=(stats.waterYields??0)+1;
 }
 // Only optional work is subject to these limits. Count decisions at
 // most once per reservation, after visible sync has had first choice.
 function hiddenByteLimit(){
  if(terrainUploads==='off')return 0;
  if(terrainUploads==='eager')return Infinity;
  const elapsed=now()-start;
  if(over||gpuBusy||world?.full||load?.stats.level===2||elapsed>=10){
   stats.hiddenPressure++;
   return 0;
  }
  if(stats.pacingPressure||load?.stats.level||previousCpuMs>10||elapsed>5){
   stats.hiddenReduced++;
   return 4*1048576;
  }
  return 8*1048576;
 }
 // Warm arrival resources only after visible draws and captures. Bound
 // deferral so a busy approach cannot starve texture and mesh preparation.
 function arrival(owner){
  if(!owner?.pending||disposed){arrivalWait=0;return;}
  if(active&&(busy||capturing||uploads||gpuBusy||load?.stats.level===2||world?.full||stats.pacingPressure||now()-start>=softLimit)){
   if(arrivalWait<frameLimit){
    arrivalWait++;stats.arrivalDeferred++;return;
   }
   stats.arrivalDeadline++;
  }
  arrivalWait=0;
  stats.arrivalSteps++;
  owner.step();
 }
 function finish(){
  if(!active)return;
  const end=now();
  if(load&&!page?.hidden){
   load.observe(end-(worldStart??start),lastGpuFrame===frame?stats.gpuMs:null,stats.pacingPressure);
  }
  worldStart=undefined;
  frame++;
  const cpuMs=end-start;
  over=cpuMs>softLimit;
  previousCpuMs=cpuMs;
  if(over)stats.peaks++;
  stats.peakReservations=Math.max(stats.peakReservations,uploads);
  renderedUploads=uploads;uploads=0;busy=false;
  if(gpuBusy&&optional)over=true;
  // A camera jump may invalidate several completed worker jobs. Wake
  // their publishers without consuming the next live upload reservation.
  for(let i=queue.length-1;i>=0;i--){
   if(queue[i].obsolete?.())release(queue.splice(i,1)[0],false);
  }
  // FIFO deadlines are ordered. If a prefix cannot fit at one job per
  // later submission, release one now even on a busy frame. Never
  // accelerate a second job into that frame. Only actual deadlines can
  // force multiple grants. Preserve the independent wall-clock watchdog.
  if(queue.length){
   const normal=over||frame===predictedWater?0:1;
   let count=normal;
   if(!normal)for(let i=0;i<queue.length;i++){
    const later=queue[i].at+frameLimit-frame;
    if(i+1>later){count=1;break;}
   }
   for(let i=0;i<count;i++){
    const job=queue.shift(),expired=frame-job.at>=frameLimit;
    if(!expired&&!normal)stats.spreadTerrain++;
    release(job,expired);
   }
   while(queue.length&&frame-queue[0].at>=frameLimit)release(queue.shift(),true);
  }
  if(frame===1||frame%60===0)canvas.dataset.frameBudget=JSON.stringify(stats);
 }
 function dispose(){
  disposed=true;
  page?.removeEventListener('visibilitychange',visibility);
  flush();
 }
 if(!enabled)canvas.dataset.frameBudget=JSON.stringify(stats);
 return {beginWorld,world,begin,arrival,sampleGpu,endSample,shadows,deferMovingShadows,captures,waterCapture,reserveWater,yieldWater,terrain,finish,dispose,stats,
  get waterConflict(){return active&&!disposed&&frame!==waterTurn&&(uploads>0||busy||capturing);},
  get unusedTerrainSlot(){return uploads>0&&!busy&&!capturing&&!disposed;},
  get hiddenByteLimit(){return this.unusedTerrainSlot?hiddenByteLimit():0;},
  get renderedUploads(){return renderedUploads;}};
}
