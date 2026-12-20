// Runs in the page. Switch legs in the same callback that observed the last
// pose. No screenshot, GC, Playwright round trip or idle wait gates a turn.
export function continuousMotion({legs,minMotionMs}){
 const game=document.querySelector('#game'),track=game.flightViewTrack;
 return new Promise((resolve,reject)=>{
  let hidden=document.hidden,lap=0,leg=0,gaps=[],maxWallGapMs=0;
  const hide=()=>{hidden=true;};
  document.addEventListener('visibilitychange',hide);
  track.load(legs[0]);
  requestAnimationFrame(first=>{
   if(window.m9Trace)window.m9First=first;
   const wall=Date.now(),start=performance.now();
   let last=first,lastWall=wall;
   track.play();
   function frame(t){
    try{
     const now=Date.now(),gap=t-last,wallGap=now-lastWall;
     last=t;
     lastWall=now;
     maxWallGapMs=Math.max(maxWallGapMs,wallGap);
     gaps.push(gap);
     if(hidden||document.hidden||gap>=1000||gap<=0||wallGap>=1000||wallGap<0)
      throw Error(JSON.stringify({lap,leg,hidden,gap,wallGap}));
     if(!track.playing){
      const d=game.dataset,motionMs=t-first,elapsedMs=performance.now()-start,wallMs=now-wall;
      if(Math.abs(wallMs-motionMs)>500||Math.abs(elapsedMs-motionMs)>500)
       throw Error('Clocks diverged at '+motionMs);
      const saved=window.saveCheckpoint({lap,leg,gaps,hidden,motionMs,wallMs,elapsedMs,maxWallGapMs,
       renderer:d.renderer,stream:{...JSON.parse(d.terrainStream),...game.readTerrainActivity()},
       atlas:JSON.parse(d.terrainAtlas),resources:JSON.parse(d.foundation),budget:JSON.parse(d.frameBudget)});
      saved.catch(reject);
      if(leg&&Math.min(motionMs,wallMs,elapsedMs)>=minMotionMs){
       document.removeEventListener('visibilitychange',hide);
       return saved.then(resolve,reject);
      }
      if(leg)lap++;
      leg=1-leg;
      gaps=[];
      maxWallGapMs=0;
      track.load(legs[leg]);
      track.play();
     }
     requestAnimationFrame(frame);
    }catch(error){reject(error);}
   }
   requestAnimationFrame(frame);
  });
 });
}
