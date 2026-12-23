// Follow one-second AS 33 Me poses at wall-clock speed around a hitch.
// Keep the separate cloud readback loop out of the frame-time results.
export async function sunWindow({centre,measure,hold=false}){
 const c=document.querySelector('#game'),{rows,sky}=window.route;
 const frame=()=>new Promise(requestAnimationFrame);
 const boundary=Math.round(centre/15)*15;
 let field;
 function apply(time){
  const i=Math.floor(time),f=time-i;
  const pose=rows[i].map((v,k)=>v+(rows[i+1][k]-v)*f);
  // The route never crosses a quaternion sign change.
  for(const k of [3,10]){
   const norm=Math.hypot(...pose.slice(k,k+4));
   for(let j=k;j<k+4;j++)pose[j]/=norm;
  }
  const sample=sky.findLast(s=>s.time<=(hold?Math.min(time,boundary-1):time));
  c.m36Step(time,sample===field?null:sample.weather);
  field=sample;
  c.flightViewTrack.load([pose]);
 }
 if(!measure){
  apply(centre-4);
  return;
 }
 let timing;
 if(measure===true){
  const times=[];
  let now=await frame(),start=now;
  while(now-start<8000){
   apply(centre-4+(now-start)/1000);
   const next=await frame();
   times.push(next-now);
   now=next;
  }
  times.sort((a,b)=>a-b);
  timing={frames:times.length,median:times[times.length>>1],p95:times[Math.floor(times.length*.95)],
   peak:times.at(-1),over40:times.filter(v=>v>40).length};
 }
 // Untimed consecutive sky samples including the nearest weather update.
 // A large difference can be motion, a lighting step or a flash.
 apply(boundary-1);
 for(let i=0;i<60;i++)await frame();
 const buffer=document.createElement('canvas');
 buffer.width=384;buffer.height=96;
 const ctx=buffer.getContext('2d',{willReadFrequently:true});
 let previous;
 const deltas=[];
 for(let f=-60;f<=60;f++){
  apply(boundary+f/60);
  await frame();
  ctx.drawImage(c,216,80,1152,288,0,0,384,96);
  const pixels=ctx.getImageData(0,0,384,96).data;
  if(!pixels.some((v,k)=>k%4===1&&v>10))throw Error('Blank WebGPU sky readback');
  let energy=0,sum=0;
  if(previous){
   for(let i=0;i<pixels.length;i+=4){
    const d=.2126*(pixels[i]-previous[i])+.7152*(pixels[i+1]-previous[i+1])+.0722*(pixels[i+2]-previous[i+2]);
    energy+=d*d;sum+=d;
   }
   deltas.push({f,history:c.dataset.cloudHistory,rms:Math.sqrt(energy*4/pixels.length),mean:sum*4/pixels.length});
  }
  previous=pixels;
 }
 return {centre,timing,boundary,deltas};
}

// Untimed, after the route. Compare every mask texel, including gutters,
// against the red bytes from the previous HTML image / canvas path.
export async function compareCoastMasks(urls){
 const {createCoastMaskReader}=await import('/src/scenery/water/coast-mask-reader.js');
 const reader=createCoastMaskReader(()=>{throw Error('Expected worker decoding');});
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let pixels=0,differences=0;
 try{
  for(const url of urls){
   const image=new Image();
   image.src=url;
   const [mask]=await Promise.all([reader.read(url),image.decode()]);
   if(mask.width!==image.naturalWidth||mask.height!==image.naturalHeight)throw Error('Mask dimensions changed '+url);
   canvas.width=mask.width;canvas.height=mask.height;
   ctx.drawImage(image,0,0);
   const reference=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   for(let i=0;i<reference.length;i+=4)if(reference[i]!==mask.red[i/4])differences++;
   pixels+=reference.length/4;
  }
 }finally{reader.dispose();}
 return {images:urls.length,pixels,differences};
}
