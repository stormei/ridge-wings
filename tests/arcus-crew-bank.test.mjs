import {FlightPart} from './flight-part-fixture.mjs';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {bindArcusCrewHead} from '../src/aircraft/arcus/arcus-crew-motion.js';
test('pilot looks into either bank and returns forward, ignoring small roll corrections',()=>{
 for(const bank of [-.65,.65]){
  const head=bindArcusCrewHead(new FlightPart(fixture.world,'Group'),0);
  for(let i=0;i<120;i++)head.update(1/60,{bank});
  assert(Math.abs(head.pose.yaw)>.35);assert(Math.sign(head.pose.yaw)===-Math.sign(bank));
  const facing=Vector3.TransformNormal(new Vector3(0,0,-1),head.matrix).normalize();assert(Math.sign(facing.x)===Math.sign(bank),'Source-frame pilot right is +X');
  // Remain inside the initial forward-looking interval, before idle scans.
  for(let i=0;i<75;i++)head.update(1/60,{bank:0});assert(Math.abs(head.pose.yaw)<.03);head.dispose();
 }
 const head=bindArcusCrewHead(new FlightPart(fixture.world,'Group'),1);for(let i=0;i<120;i++)head.update(1/60,{bank:.03});assert.equal(head.pose.yaw,0);head.dispose();
});
test('idle scans include small and wider glances, with smooth bounded movement',()=>{
 const head=bindArcusCrewHead(new FlightPart(fixture.world,'Group'),0),peaks=[];let peak=0,previous=0;
 for(let i=0;i<60*240;i++){
  head.update(1/60);const angle=Math.abs(head.pose.yaw);
  assert(Math.abs(head.pose.yaw-previous)<.045);previous=head.pose.yaw;peak=Math.max(peak,angle);
  if(angle<.02&&peak>.1){peaks.push(peak);peak=0;}
 }
 assert(peaks.some(p=>p>.55)&&peaks.some(p=>p>.12&&p<.35),'Both small checks and wide scans occur');head.dispose();
});
