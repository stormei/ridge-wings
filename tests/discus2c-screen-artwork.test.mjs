import test from 'node:test';
import assert from 'node:assert/strict';
import {CockpitState} from '../aircraft/discus2c-rebuild/cockpit-state.js';
import {CockpitDisplays} from '../aircraft/discus2c-rebuild/cockpit-displays.js';
import {performControl} from '../aircraft/discus2c-rebuild/cockpit-controls.js';

function canvas(){const ops=[],values={};const context=new Proxy({ops},{get(t,key){if(key in t)return t[key];if(key in values)return values[key];return(...args)=>ops.push([key,...args]);},set(t,key,value){values[key]=value;ops.push([key,value]);return true;}});return {width:0,height:0,getContext:()=>context};}
function fixture(){const original=globalThis.document;globalThis.document={createElement:canvas};const state=new CockpitState(),displays=new CockpitDisplays(state);let clock=0;globalThis.document=original;return {state,displays,draw(){for(const d of Object.values(displays.displays))d.ctx.ops.length=0;displays.draw(clock+=200);return Object.fromEntries(Object.entries(displays.displays).map(([name,d])=>[name,JSON.stringify(d.ctx.ops)]));}};}

test('radio and vario controls still change their rendered LCDs',()=>{
 for(const [id,gesture,screen]of [['radioMHz','rotate','radio'],['radioKHz','rotate','radio'],['radioSwap','click','radio'],['radioMemory','click','radio'],['radioMonitor','click','radio'],['radioVolume','rotate','radio'],['varioMC','rotate','vario'],['varioVolume','rotate','vario'],['varioMC','click','vario'],['varioScreen','click','vario'],['varioDown','click','vario']]){
  const f=fixture(),before=f.draw();assert.equal(performControl(f.state,id,gesture,1),true,id);const after=f.draw();assert.notEqual(after[screen],before[screen],id+' must change screen pixels');assert.equal(after[screen==='vario'?'radio':'vario'],before[screen==='vario'?'radio':'vario'],id+' must not change the other instrument');f.displays.dispose();
 }
});
test('navigation encoders and all eight softkeys remain connected to their visible fields',()=>{
 for(const [id,gesture]of [...[1,2,3,4].map(i=>['navKnob'+i,'rotate']),...[1,2,3,4,5,6,7,8].map(i=>['navButton'+i,'click']),['navCard','click']]){
  const f=fixture();f.state.state.brightness=.8;const before=f.draw();assert.equal(performControl(f.state,id,gesture,1),true,id);assert.notEqual(f.draw().nav,before.nav,id+' must change navigation pixels');f.displays.dispose();
 }
});
test('circuit breakers blank only their own displays, and screen pages still draw',()=>{
 const f=fixture(),before=f.draw();performControl(f.state,'cb1','click',1);const off=f.draw();assert.match(off.vario,/OFF/);assert.equal(off.radio,before.radio);assert.equal(off.nav,before.nav);
 performControl(f.state,'cb1','click',1);for(let page=0;page<4;page++){f.state.state.varioPage=page;assert.doesNotThrow(()=>f.draw());}
 performControl(f.state,'cb3','click',1);assert.match(f.draw().radio,/OFF/);f.displays.dispose();
});

test('vario knot scale places zero left, climb above and sink below on an open arc',async()=>{
 const {varioScaleAngle,drawVarioLCD}=await import('../aircraft/discus2c-rebuild/screen-artwork.js');
 assert.equal(varioScaleAngle(0),Math.PI);
 assert.ok(Math.sin(varioScaleAngle(5))<0);assert.ok(Math.sin(varioScaleAngle(-5))>0);
 assert.equal(varioScaleAngle(30),varioScaleAngle(10));assert.equal(varioScaleAngle(-30),varioScaleAngle(-10));
 for(const linear of [true,false])assert.ok(varioScaleAngle(-5,linear)<varioScaleAngle(0,linear)&&varioScaleAngle(5,linear)>varioScaleAngle(0,linear));
 const c=canvas().getContext('2d'),s=new CockpitState().state;s.verticalSpeed=1;s.varioMode='TE';
 drawVarioLCD(c,480,640,s,{netto:-1});
 assert.ok(c.ops.some(op=>op[0]==='fillText'&&op[1]==='1.9'),'TE climb converted from m/s to knots');
 assert.ok(c.ops.some(op=>op[0]==='fillText'&&op[1]==='10'),'ten-knot endpoints');
 assert.ok(c.ops.some(op=>op[0]==='arc'&&Math.abs(op[4]-Math.PI/3)<1e-10&&Math.abs(op[5]-Math.PI*5/3)<1e-10),'open C scale');
 s.varioMode='NETTO';c.ops.length=0;drawVarioLCD(c,480,640,s,{netto:-1});
 assert.ok(c.ops.some(op=>op[0]==='fillText'&&op[1]==='-1.9'),'NETTO retains its independent reading');
});
