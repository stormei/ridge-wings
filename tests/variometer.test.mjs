import test from 'node:test';import assert from 'node:assert/strict';
import {createVariometer,createVarioTone} from '../src/flight/variometer.js';
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('steady glide retains sink, not netto zero',()=>{
 const v=createVariometer();v.reset({altitudeM:2000,tasMps:35,verticalMps:-.7});let r;
 for(let i=1;i<=1200;i++)r=v.update({altitudeM:2000-.7*i/120,tasMps:35,dt:1/120});near(r.electronic,-.7);near(r.average,-.7);
});
test('energy-conserving pull-up and dive do not indicate false lift at altitude',()=>{
 for(const direction of [-1,1]){const v=createVariometer();v.reset({altitudeM:3500,tasMps:45});let r;
 for(let i=1;i<=1200;i++){const s=45+direction*i/120;r=v.update({altitudeM:3500+(2025-s*s)/(2*9.80665),tasMps:s,dt:1/120});near(r.raw,0,1e-6)}near(r.electronic,0)}
});
test('thermal entry has separate damping and true trailing 20-second average',()=>{
 const v=createVariometer();v.reset({altitudeM:1000,tasMps:30});let r;
 for(let i=1;i<=150;i++)r=v.update({altitudeM:1000+2*i*.01,tasMps:30,dt:.01});near(r.electronic,2*(1-Math.exp(-1)));assert.ok(r.mechanical<r.electronic);
 for(let i=1;i<=2100;i++)r=v.update({altitudeM:1003,tasMps:30,dt:.01});near(r.average,0);
});
test('actual sink remains during speed change',()=>{
 const v=createVariometer();v.reset({altitudeM:2000,tasMps:40,verticalMps:-.8});let r;
 for(let i=1;i<=600;i++){const t=i/120,s=40-t;r=v.update({altitudeM:2000+(1600-s*s)/(2*9.80665)-.8*t,tasMps:s,dt:1/120})}near(r.electronic,-.8);
});
test('beep phase remains continuous as climb changes; mute and sink work',()=>{
 const tone=createVarioTone();tone.update(1,100);const a=tone.update(1,100.05),b=tone.update(3,100.06);assert.ok(b.phase>a.phase&&b.phase-a.phase<.1);assert.equal(tone.update(3,101,false).gain,0);assert.equal(tone.update(-2,102).mode,'sink');
});
test('reset clears previous flight and invalid samples do not poison state',()=>{
 const v=createVariometer();v.reset({altitudeM:1000,tasMps:40});v.update({altitudeM:1010,tasMps:40,dt:1});v.reset({altitudeM:3000,tasMps:20,verticalMps:-1});near(v.read().average,-1);v.update({altitudeM:NaN,tasMps:30,dt:1});near(v.read().electronic,-1);
});
