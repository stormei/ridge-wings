// Reserve a render for a completed ground update before the visible mesh
// and its image change together. The renderer calls finish after submission,
// so a released job runs between frames, never in the middle of a draw.
export function createFlightFrameBudget(canvas,{
 enabled=true,now=()=>performance.now(),page=globalThis.document,
 frameLimit=3,timeLimit=75,softLimit=14
}={}){
 const stats={enabled,terrain:0,deferredTerrain:0,deferredCabin:0,deferredOutdoor:0,
  deferredShadows:0,peaks:0,overlap:0,deadline:0,maxWaitFrames:0};
 const queue=[];
 let active=false,disposed=false,frame=0,start=0,uploads=0,renderedUploads=0,over=false,busy=false;
 let cabinWait=0,outdoorWait=0,lastShadowDelay=-2;

 function release(job,expired){
  clearTimeout(job.timer);
  if(expired)stats.deadline++;
  stats.maxWaitFrames=Math.max(stats.maxWaitFrames,frame-job.at);
  if(!disposed)uploads++;
  job.resolve();
 }
 function flush(){
  while(queue.length)release(queue.shift(),false);
 }
 function visibility(){
  if(page.hidden)flush();
 }
 function terrain(zoom,force){
  if(!enabled||disposed)return null;
  if(!active){
   active=true;
   page?.addEventListener('visibilitychange',visibility);
  }
  stats.terrain++;
  // Close rings affect the runway and the next ground query. They always
  // win over a probe. Departure does not depend on the render loop either.
  if(force||zoom>=16||page?.hidden||(!uploads&&!queue.length&&!over)){
   uploads++;
   return null;
  }
  stats.deferredTerrain++;
  return new Promise(resolve=>{
   const job={at:frame,resolve};
   queue.push(job);
   // Also bound the wait if RAF is paused, throttled or detached.
   job.timer=setTimeout(()=>{
    const i=queue.indexOf(job);
    if(i!==-1)release(queue.splice(i,1)[0],true);
   },timeLimit);
  });
 }
 function begin(){
  if(active)start=now();
 }
 function deferMovingShadows(){
  // Only movement within both cascades' spare coverage can be deferred.
  // The next frame gets priority even if a second upload is pending.
  if(!active||!uploads||frame-lastShadowDelay<=1)return false;
  lastShadowDelay=frame;
  stats.deferredShadows++;
  return true;
 }
 function shadows(changed){
  if(active&&changed)busy=true;
 }
 function captures(wantCabin,wantOutdoor,filtering,initialCabin,initialOutdoor){
  // The first captures seed the history textures. The remaining GGX bands
  // always finish in order before the next outdoor capture can start.
  let cabin=wantCabin,outdoor=wantOutdoor;
  if(active){
   busy||=filtering||uploads>0;
   if(!wantCabin)cabinWait=0;
   if(!wantOutdoor)outdoorWait=0;
   if(wantCabin&&!initialCabin&&(busy||(initialOutdoor&&wantOutdoor)||(!cabinWait&&over))&&cabinWait<frameLimit){
    cabin=false;cabinWait++;stats.deferredCabin++;
   }
   if(cabin)cabinWait=0;
   if(wantOutdoor&&!initialOutdoor&&(busy||cabin||(!outdoorWait&&over))&&outdoorWait<frameLimit){
    outdoor=false;outdoorWait++;stats.deferredOutdoor++;
   }
   if(outdoor)outdoorWait=0;
   const probe=cabin||outdoor;
   if(probe&&(busy||(cabin&&outdoor)))stats.overlap++;
  }
  return {cabin,outdoor};
 }
 function finish(){
  if(!active)return;
  frame++;
  over=now()-start>softLimit;
  if(over)stats.peaks++;
  renderedUploads=uploads;uploads=0;busy=false;
  // A slow submission can delay one turn. A run of slow submissions must
  // not starve a distant image. Re-check mesh dependencies after the wait.
  if(queue.length&&!over)release(queue.shift(),false);
  while(queue.length&&frame-queue[0].at>=frameLimit)release(queue.shift(),true);
  if(frame===1||frame%60===0)canvas.dataset.frameBudget=JSON.stringify(stats);
 }
 function dispose(){
  disposed=true;
  page?.removeEventListener('visibilitychange',visibility);
  flush();
 }
 if(!enabled)canvas.dataset.frameBudget=JSON.stringify(stats);
 return {begin,shadows,deferMovingShadows,captures,terrain,finish,dispose,stats,get renderedUploads(){return renderedUploads;}};
}
