import test from 'node:test';
import assert from 'node:assert/strict';
import {practicePlan,landingSummary} from '../src/flight/me-landing.js';
import {groundEffect,createGroundRun} from '../src/flight/me-ground.js';
import {mixRumble} from '../src/flight/gamepad-feedback.js';
import {createHardwareProfile} from '../src/audio/airflow-audio.js';
import {createFlightCues} from '../src/flight/flight-cues.js';

const runway={headingDeg:302,widthM:12,lengthM:850};
test('right crosswind blows left and initial crab cancels drift',()=>{
 const p=practicePlan(runway,{wind:'right10'}),h=runway.headingDeg*Math.PI/180;
 const cross=p.east*Math.cos(h)-p.north*Math.sin(h);
 assert.ok(cross<0&&Math.abs(p.tas*.514444*Math.sin(p.crab)+cross)<1e-6);
 assert.equal(practicePlan(runway,{wind:'tail'}).from,122);
});
test('landing drag reduction is continuous, bounded and absent above 9 m',()=>{
 const props={'aero/as33-cl':1,'aero/qbar-psf':12,'metrics/Sw-sqft':108};
 const effect=h=>groundEffect(k=>k==='position/h-agl-ft'?h/.3048:props[k],true);
 assert.ok(effect(0)<effect(1)&&effect(1)<effect(5)&&effect(5)<0);
 assert.ok(Math.abs(effect(8.99))<.0001&&effect(9)===0&&effect(500)===0);
});
test('low-speed wing authority, asymmetric tip drag and loop detection',()=>{
 const p={'gear/unit[0]/WOW':1,'contact/unit[4]/WOW':1,'attitude/psi-rad':0};
 const launch={runway,ias:10,speed:7,along:90,cross:0,record(){}};
 const g=createGroundRun(launch,k=>p[k]??0,(k,v)=>p[k]=v,'paved',practicePlan(runway));
 g.after(.01);g.before(.01,0,0);
 assert.ok(g.authority<.6&&p['m71/scrub-lbft']>0);
 p['attitude/psi-rad']=1;g.after(.01);assert.ok(g.loop);
 p['contact/unit[4]/WOW']=0;p['contact/unit[3]/WOW']=1;
 g.after(.01);g.before(.01,0,0);assert.ok(p['m71/scrub-lbft']<0);
 p['gear/unit[0]/WOW']=0;g.before(.01,0,0);
 assert.equal(g.authority,1);assert.ok(!p['m71/scrub-lbft']);
});
test('first touchdown and excursion remain in report after returning to grass target',()=>{
 const l={runway,airborne:true,ias:50,speed:26,cross:14,along:60,record(){}};
 const p={'attitude/psi-rad':303*Math.PI/180,'velocities/h-dot-fps':-4};
 const g=createGroundRun(l,k=>p[k]??0,()=>{},'final',practicePlan(runway,{surface:'grass'}));
 g.after(.2);p['gear/unit[0]/WOW']=1;g.after(.01);
 l.cross=21;g.after(.01);l.cross=14;g.after(.01);
 const r=landingSummary(g);
 assert.ok(r.excursion&&r.peakOffsetM===7&&r.touchdown.offsetM===0);
 assert.equal(r.touchdown.surface,'grass');
 assert.ok(Math.abs(r.touchdown.headingErrorDeg-1)<1e-6);
});
test('touchdown sounds once and tip vibration follows the scraping side',()=>{
 const state=createFlightCues().state,profile=createHardwareProfile();
 const input={feedback:state,immersion:{mechanical:1,ground:1}};
 profile.update(input,.02);
 state.touchdown=.7;state.scrape=-.6;
 assert.ok(profile.update(input,.02).shell>0);
 assert.equal(profile.update(input,.02).shell,0);
 const left=mixRumble(state,1,{},true);
 assert.ok(left.weak>0&&left.leftTrigger>left.rightTrigger);
 state.scrape=.6;assert.ok(mixRumble(state,1,{},true).rightTrigger>0);
 input.immersion.ground=0;
 assert.equal(profile.update(input,.02).scrape,0);
 assert.equal(mixRumble(state,0,{},true).weak,0);
});
