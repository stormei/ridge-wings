// Eight untimed 1440 x 248 crops from the same cloud clock at 2,000 m.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

export function edgeMetrics(path){
 const frames=Array.from({length:8},(_,i)=>decodeRgbPng(readFileSync(path+'-sky-'+i+'.png')));
 for(const {width,height} of frames)assert.deepEqual([width,height],[1440,248]);
 const widths=[];
 let energy=0,n=0;
 // This region spans the central crown and shaded flank. Exclude the
 // cockpit yaw string and its mount in both modes.
 for(let x=610;x<860;x++){
  if(x>=698&&x<742)continue;
  let start,end,previous;
  for(let y=70;y<235;y++){
   let sum=0,squares=0,blue=0;
   for(const {out,channels,width} of frames){
    const p=channels*(width*y+x);
    const v=.2126*out[p]+.7152*out[p+1]+.0722*out[p+2];
    sum+=v;squares+=v*v;blue+=out[p+2]-out[p];
   }
   energy+=squares/frames.length-(sum/frames.length)**2;
   n++;
   // Interpolate the first two colour crossings in the time average.
   // Clear sky here has B-R above 35. Sunlit cloud is close to neutral.
   blue/=frames.length;
   const crossing=t=>y-1+(previous-t)/(previous-blue);
   if(previous>30&&blue<=30)start??=crossing(30);
   if(start!==undefined&&previous>6&&blue<=6)end??=crossing(6);
   previous=blue;
  }
  if(end!==undefined)widths.push(end-start);
 }
 assert.ok(widths.length>=190,'Check central cloud framing');
 widths.sort((a,b)=>a-b);
 return {columns:widths.length,widthPx:widths[widths.length>>1],flickerRms:Math.sqrt(energy/n)};
}

// Average in time first so random grain cannot hide a persistent stripe.
// A horizontal box suppresses isolated speckles. The vertical fourth
// difference rejects smooth gradients across the broader cloud body.
// Default banks belong to the fixed M39 inspection pose. Route tests
// use the unobstructed sky because the banks change with position.
export function bandMetrics(path,regions=[[742,982,40,192],[1180,1420,136,232]]){
 const frames=Array.from({length:8},(_,i)=>decodeRgbPng(readFileSync(path+'-rim-'+i+'.png')));
 for(const {width,height} of frames)assert.deepEqual([width,height],[1440,304]);
 let ripple=0,flicker=0,n=0;
 for(const [left,right,top,bottom] of regions){
  for(let x=left;x<right;x+=12){
   const rows=[];
   for(let y=top-4;y<bottom+4;y++){
    let row=0;
    for(let i=x;i<x+12;i++){
     let sum=0,squares=0;
     for(const {out,channels,width} of frames){
      const p=channels*(width*y+i);
      const v=.2126*out[p]+.7152*out[p+1]+.0722*out[p+2];
      sum+=v;squares+=v*v;
     }
     const mean=sum/frames.length;
     row+=mean;
     if(y>=top&&y<bottom)flicker+=(squares/frames.length-mean*mean)/12;
    }
    rows.push(row/12);
   }
   for(let j=4;j<rows.length-4;j++){
    ripple+=((rows[j-4]-4*rows[j-2]+6*rows[j]-4*rows[j+2]+rows[j+4])/16)**2;
    n++;
   }
  }
 }
 return {rippleRms:Math.sqrt(ripple/n),flickerRms:Math.sqrt(flicker/n)};
}

// The low-sun route looks three degrees up. Keep the controls, yaw
// string and horizon outside the sample rectangle at all five stops.
export function routeSkyMetrics(dir,stops){
 const views=stops.map(i=>bandMetrics(dir+i,[[204,1380,16,288]]));
 const rms=key=>Math.sqrt(views.reduce((n,v)=>n+v[key]**2,0)/views.length);
 return {ripple:rms('rippleRms'),flicker:rms('flickerRms'),views};
}
