import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// A world-fixed hillside camera, not another chase shot. Scout a contour in
// the existing loaded Romsdalen ridge region, then clearance-check the actual
// JSBSim trajectory. Neither camera nor aircraft is snapped to late terrain.
export function prepareSlopeFlyby(flight,heightAt,duration){
 let best=null;
 for(const dx of [-350,0,350])for(const dz of [-350,0,350]){
  const x=-4600+dx,z=-4200+dz;
  const gx=(heightAt(x+60,z)-heightAt(x-60,z))/120;
  const gz=(heightAt(x,z+60)-heightAt(x,z-60))/120;
  let heading=Math.hypot(gx,gz)>.05?Math.atan2(gz,gx):2.15;
  if(Math.cos(heading-2.15)<0)heading+=Math.PI;
  const heights=[];
  for(let d=-240;d<=240;d+=30)heights.push(heightAt(x+Math.sin(heading)*d,z-Math.cos(heading)*d));
  const score=Math.max(...heights)-Math.min(...heights)-Math.min(80,Math.hypot(gx,gz)*100);
  if(!best||score<best.score)best={x,z,heading,score,gx,gz};
 }
 const options={heading:best.heading,altitude:heightAt(best.x,best.z)+70,cloudTurn:true,turnDirection:1,turnEnd:8,maxTime:duration};
 flight.reset(options);
 const passTime=duration*.48,pass=flight.advance(passTime);
 const anchor=new Vector3(best.x-pass.x,options.altitude,best.z-pass.z);
 flight.reset(options);
 let altitude=options.altitude;
 for(let t=0;t<=duration+.01;t+=.25){
  const s=flight.advance(Math.min(t,duration));
  for(const side of [-15,0,15]){
   const x=anchor.x+s.x+Math.cos(s.heading)*side,z=anchor.z+s.z+Math.sin(s.heading)*side;
   altitude=Math.max(altitude,heightAt(x,z)+65-s.y);
  }
 }
 options.altitude=altitude;anchor.y=altitude;
 flight.reset(options);const actualPass=flight.advance(passTime);
 const center=anchor.clone().add(new Vector3(actualPass.x,actualPass.y,actualPass.z));
 const right=new Vector3(Math.cos(actualPass.heading),0,Math.sin(actualPass.heading));
 const uphill=best.gx*right.x+best.gz*right.z>=0?1:-1;
 const camera=center.clone().add(right.scale(uphill*32));
 // Look slightly down across the pass: the slope, rather than empty sky,
 // provides the moving backdrop and makes clearance/speed readable.
 camera.y=Math.max(heightAt(camera.x,camera.z)+8,center.y+10);
 flight.reset(options);
 return {anchor,camera};
}
