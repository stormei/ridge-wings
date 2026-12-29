import {FlightPart,FlightMaterial,AircraftMap,streams,CreatePlaneVertexData} from './flight-part-fixture.mjs';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {bindCockpitSystems} from '../aircraft/arcus-s/cockpit-systems.mjs';
import {arcusDisplayKey,paintArcusDisplay} from '../src/aircraft/arcus/arcus-display-finish.js';
function context(){const labels=[];return {labels,font:'',fillText:s=>labels.push(String(s)),measureText:s=>({width:String(s).length*20}),createLinearGradient:()=>({addColorStop(){}}),clearRect(){},drawImage(){},fillRect(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},rect(){},clip(){}};}
test('per-display signatures isolate radios/QNH and keep displayed precision, including heading wrap',()=>{
 const d={iasKph:107,altitudeM:1400,varioMps:1.23,headingDeg:359.9,qnhHpa:1013.25,activeMHz:123.5,standbyMHz:122.475,latitude:62.6,longitude:9.8};
 for(const kind of ['RADIO','ALTIMETER','COMPASS'])assert.equal(arcusDisplayKey(kind,d),arcusDisplayKey(kind,{...d,altitudeM:1450,varioMps:2}));
 assert.notEqual(arcusDisplayKey('NAV',d),arcusDisplayKey('NAV',{...d,altitudeM:1401}));
 const ctx=context();paintArcusDisplay(ctx,'NAV',{...d,headingDeg:359.9,varioMps:-.0001});assert(ctx.labels.includes('000°'));assert(ctx.labels.includes('0.0'));assert(!ctx.labels.some(s=>s.includes('-0.0')));
});
test('LCD updates are bounded while needles respond on every flight packet; pending updates are not lost',()=>{
 let now=0;const model=new FlightPart(fixture.world,'Group'),originals=[],contexts=[];
 for(const kind of ['ALTIMETER','VARIO','RADIO','COMPASS','NAV']){
  const m=new FlightMaterial({unlit:true,map:new AircraftMap({width:1024,height:1024})}),o=new FlightPart(fixture.world,'Mesh',streams(CreatePlaneVertexData({size:1})),m);o.userData.instrument_display_kind=kind;model.attach(o);originals.push(m);
 }
 const needle=new FlightPart(fixture.world,'Object');Object.assign(needle.userData,{instrument_kind:'ASI',instrument_axis_blender:[0,0,1],instrument_rest_angle_deg:0});model.attach(needle);
 const api=bindCockpitSystems(model,{canvasFactory:()=>{const ctx=context();contexts.push(ctx);return {getContext:()=>ctx};},displayKey:arcusDisplayKey,displayPainter:paintArcusDisplay,displayInterval:100,displayClock:()=>now});
 const base={iasKph:100,altitudeM:1400,varioMps:1,headingDeg:90,qnhHpa:1013,activeMHz:123.5,standbyMHz:122.475};api.setFlightData(base);
 assert.equal(api.state.live_textures,5);assert(Object.values(api.state.display_redraws).every(v=>v===1));const q=needle.quaternion.clone();
 now=16;const next={...base,iasKph:110,altitudeM:1401,varioMps:1.2,headingDeg:92};api.setFlightData(next);assert(fixture.angle(needle.quaternion,q)>.1,'Needles are not LCD-throttled');assert(Object.values(api.state.display_redraws).every(v=>v===1));
 now=120;api.setFlightData(next);assert.equal(api.state.display_redraws.NAV,2);assert.equal(api.state.display_redraws.COMPASS,2);assert.equal(api.state.display_redraws.VARIO,2);assert.equal(api.state.display_redraws.RADIO,1);assert.equal(api.state.display_redraws.ALTIMETER,1);
 for(let i=0;i<60;i++){now+=16;api.setFlightData({...next,altitudeM:1500+i});}
 assert(api.state.display_redraws.NAV<=11);assert.equal(api.state.display_redraws.RADIO,1);assert.equal(api.state.display_redraws.ALTIMETER,1);
 const live=model.children.slice(0,5).map(o=>o.material.map);let releases=0;live.forEach(t=>fixture.watchDisposal(t,()=>releases++));api.resetFlightData();assert.equal(releases,5);model.children.slice(0,5).forEach((o,i)=>assert.equal(o.material,originals[i]));
});
test('finished LCDs display real values/units and preserve navigation-frame and mechanical dial paths',()=>{
 const ctx=context(),d={iasKph:107,altitudeM:1474,varioMps:-1.4,headingDeg:71,latitude:62.65132,longitude:9.85165,activeMHz:123.5,standbyMHz:122.475};
 for(const kind of ['NAV','RADIO','VARIO'])assert.equal(paintArcusDisplay(ctx,kind,d),true);
 for(const s of ['107','1474','-1.4','071°','km/h','m/s','123.500','122.475'])assert(ctx.labels.includes(s),s);
 for(const kind of ['ALTIMETER','COMPASS'])assert.equal(paintArcusDisplay(ctx,kind,d),false);
 assert.equal(paintArcusDisplay(ctx,'NAV',{...d,navigationFrame:{}}),false,'Existing supplied navigation artwork is retained');
});
