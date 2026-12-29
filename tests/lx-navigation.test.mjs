import test from 'node:test';
import assert from 'node:assert/strict';
import {LXNavigation,NAVIGATION_CONTROLS,syncNavigationFlight} from '../src/flight/instruments/lx/navigation.js';
import {CockpitState} from '../aircraft/discus2c-rebuild/cockpit-state.js';
import {createAS33Avionics} from '../aircraft/as33/avionics.js';
import * as sample from './fixtures/render-source.mjs';

function context(){const ops=[];return new Proxy({ops},{get:(o,k)=>o[k]??((...v)=>{ops.push([k,...v]);}),set:(o,k,v)=>(o[k]=v,true)});}
const frame={speedKts:60,altitudeM:1250,varioMps:1.8,headingDeg:370,x:100,z:-200,taskPoints:[{name:'START',x:0,z:0},{name:'FINISH',x:3000,z:-4000}]};
test('Discus LX9000 and AS33 LX9070 execute the same commands and keep independent state',()=>{
 const discus=new CockpitState(),as33=new LXNavigation({profile:'lx9070'}),other=new LXNavigation({profile:'lx9070'});
 for(const {action}of NAVIGATION_CONTROLS){discus.state.navPage=as33.state.navPage=0;assert.equal(discus.action(action),as33.action(action),action);for(const key of ['navPage','zoom','mc','navNorthUp','thermalOverlay','waypoint','mapStyle','brightness','navGrid'])assert.equal(discus.state[key],as33.state[key],key);}
 assert.equal(other.state.zoom,8);assert.equal(other.state.navNorthUp,true);
 as33.reset();as33.action('zoom');assert.equal(discus.state.zoom,6.4);assert.equal(other.state.zoom,8);
});
test('live telemetry preserves pilot settings, converts units, and follows task advancement',()=>{
 const nav=new LXNavigation();nav.update({...frame,taskWaypointIndex:0},1000);nav.action('zoom');nav.action('waypoint');nav.update({...frame,taskWaypointIndex:0},1500);
 assert.equal(nav.state.waypoint,1);assert.equal(nav.state.zoom,6.4);assert.equal(nav.state.speed,111.12);assert.equal(nav.state.north,200);assert.equal(nav.state.heading,10);assert.equal(nav.state.elapsed,.5);
 nav.update({...frame,taskWaypointIndex:1},2000);assert.equal(nav.state.waypoint,1);
 nav.action('waypoint');assert.equal(nav.state.waypoint,0);nav.update({...frame,taskWaypointIndex:1},2500);assert.equal(nav.state.waypoint,0);
 syncNavigationFlight(nav.state,{...frame,taskPoints:[frame.taskPoints[0]]});assert.equal(nav.state.waypoint,0);
});
test('both profiles render live flight values at their installation size',()=>{
 for(const profile of ['lx9000','lx9070']){const nav=new LXNavigation({profile});nav.update(frame);const c=context();nav.draw(c);assert.ok(c.ops.some(([op,x,y])=>op==='scale'&&x===nav.profile.width/600&&y===nav.profile.height/900));assert.ok(c.ops.some(([op,text])=>op==='fillText'&&text==='1250'));}
});
test('power prevents commands, brightness dims the display, and MC changes reach flight systems',()=>{
 const values=[],nav=new LXNavigation({onMacCready:v=>values.push(v)});nav.action('navButton:4');assert.deepEqual(values,[2]);nav.powered=false;assert.equal(nav.action('zoom'),false);const c=context();nav.draw(c);assert.ok(c.ops.some(([op])=>op==='fillRect'));assert.ok(!c.ops.some(([op])=>op==='fillText'));nav.powered=true;nav.state.brightness=.5;nav.draw(c);assert.equal(c.fillStyle,'rgba(0,0,0,0.5)');
});
test('AS33 cockpit binds the shared navigation without replacing atlas UV coordinates',()=>{
 const saved=globalThis.document;globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context()})};
 try{
  const model=sample.branch();for(const name of ['Winter_ASI_hand','Mechanical_vario_hand','LX9070_colour_display','Electronic_vario_dial']){const material=sample.surface(),texture=sample.imageMap({width:2048,height:2048});material.map=material.emissiveMap=texture;const mesh=sample.part(sample.panel(),material);mesh.name=name;model.attach(mesh);}
  const panel=createAS33Avionics(model);panel.setFlightData({iasKph:111.12,altitudeM:1250,varioMps:1.8,headingDeg:45,x:100,z:-200,taskPoints:frame.taskPoints});
  assert.equal(panel.navigation.profile.name,'LX9070');assert.equal(panel.navigation.state.altitude,1250);const texture=model.getObjectByName('LX9070_colour_display').material.emissiveMap;assert.equal(texture.repeat.x,2048/528);assert.equal(texture.offset.x,-832/528);assert.equal(texture.image.height,816);
  const needles=['Winter_ASI_hand','Mechanical_vario_hand'].map(name=>model.getObjectByName(name));
  const prior=needles.map(needle=>needle.quaternion.clone());
  const next={iasKph:154,altitudeM:1330,varioMps:-2.2,headingDeg:45,x:100,z:-200};
  panel.setFlightData(next);
  assert.ok(needles.every((needle,i)=>sample.angle(needle.quaternion,prior[i])>.1));
  const moved=needles.map(needle=>needle.quaternion.clone());
  panel.setFlightData(next);
  assert.ok(needles.every((needle,i)=>sample.angle(needle.quaternion,moved[i])<1e-6),'the needle motion must not accumulate between updates');
 }finally{globalThis.document=saved;}
});

test('AS33 radio tunes valid COM channels and the compass follows wrapped flight headings',()=>{
 const saved=globalThis.document;
 globalThis.document={createElement:()=>{const ctx=context();return {width:0,height:0,getContext:()=>ctx};}};
 try{
  const model=sample.branch();
  for(const name of ['Winter_ASI_hand','Mechanical_vario_hand','LX9070_colour_display','Electronic_vario_dial',
   'VHF_radio_readout','Compass_graduated_card','Radio_tuning_encoder']){
   const material=sample.surface(),texture=sample.imageMap({width:2048,height:2048});
   material.map=material.emissiveMap=texture;
   const mesh=sample.part(sample.panel(),material);
   mesh.name=name;mesh.userData.as33FreshInstrument=true;
   if(name==='Radio_tuning_encoder')mesh.userData.as33InstrumentPivot=[0,0,0];
   model.attach(mesh);
  }
  const panel=createAS33Avionics(model),radio=panel.radioCompass;
  assert.equal(radio.state.active,118650);
  assert.equal(radio.setStandby('120.015'),true);
  assert.equal(radio.setStandby('120.020'),false);
  const knob=model.getObjectByName('Radio_tuning_encoder');
  assert.equal(radio.actuate({id:'as33Fine',rotate:'fine'},'rotate',1),true);
  assert.equal(radio.state.standby,120025);
  assert.ok(sample.angle(knob.quaternion,sample.part().quaternion)>.1);
  assert.equal(radio.action('coarse'),true);
  assert.equal(radio.state.standby,121025);
  assert.equal(radio.action('swap'),true);
  assert.equal(radio.state.active,121025);
  assert.equal(radio.state.standby,118650);
  assert.equal(radio.setStandby('136.990'),true);
  assert.equal(radio.action('fine'),false);
  const ctx=model.getObjectByName('Compass_graduated_card').material.map.image.data.getContext('2d');
  panel.setFlightData({headingDeg:450});
  assert.equal(radio.headingLabel(),'090');
  assert.ok(ctx.ops.some(([op,text,x])=>op==='fillText'&&text==='E'&&x===210));
  panel.setFlightData({headingDeg:-1});
  assert.equal(radio.headingLabel(),'359');
  panel.setFlightData({headingDeg:361});
  assert.equal(radio.headingLabel(),'001');
  assert.equal(radio.state.active,121025);
  panel.reset();
  assert.equal(radio.state.active,118650);
  assert.equal(radio.state.heading,0);
  assert.equal(sample.angle(knob.quaternion,sample.part().quaternion),0);
 }finally{globalThis.document=saved;}
});
