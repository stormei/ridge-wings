import test from 'node:test';
import assert from 'node:assert/strict';
import {as33MeEyeExposure,as33MePanelLighting} from '../aircraft/as33-me/panel-lighting.js';
import {penumbraScale} from '../src/rendering/babylon/as33-shadow-filter.js';
import {aircraftWeather} from '../src/aircraft/aircraft-weather.js';

test('Penumbra uses blocker separation in metres independent of shadow camera range',()=>{
 const shadow={camera:{near:6.6,far:9.4,left:-.58,right:.58},mapSize:{x:2048}};
 const gap=.12;
 const first=penumbraScale(shadow,.016)*gap/2.8;
 shadow.camera.far=12.2;
 assert.ok(Math.abs(first-penumbraScale(shadow,.016)*gap/5.6)<1e-6);
 assert.ok(first>3&&first<3.5);
 assert.ok(penumbraScale(shadow,.00465)<penumbraScale(shadow,.016));
 assert.equal(penumbraScale(null,.016),0);
});

test('Overcast transfers directional skylight to diffuse cabin light only under the deck',()=>{
 const sky=(cover,altitude)=>{
  const weather=aircraftWeather({base:1600,depth:1000,cover,altitude,sunHeight:.6,highCover:0});
  const {sky,shadowRadius,shadowStrength,ambient,diffuse}=as33MePanelLighting(true,{},weather.direct);
  return {power:sky*weather.diffuse,shadowRadius,shadowStrength,fill:(ambient+diffuse)*weather.diffuse};
 };
 const clear=sky(0,900),scattered=sky(.65,900),deck=sky(1,900);
 assert.deepEqual(sky(1,3000),clear);
 assert.ok(clear.power>scattered.power && scattered.power>deck.power);
 assert.ok(clear.fill<scattered.fill && scattered.fill<deck.fill);
 assert.ok(deck.shadowRadius>2*clear.shadowRadius);
 assert.ok(deck.shadowStrength<.15);
 assert.ok(deck.shadowStrength*deck.power<.05*clear.power*clear.shadowStrength);
});

test('AS 33 Me exposure follows gaze, exterior irradiance and the visible field',()=>{
 const sample={fov:69,sunDot:0,gazeY:0,exterior:4};
 function settle(overrides,hz=60,seconds=5){
  let gain=1;
  for(let i=0;i<hz*seconds;i++)gain=as33MeEyeExposure(gain,1/hz,{...sample,...overrides});
  return gain;
 }
 const panel=settle({gazeY:-.5}),horizon=settle({}),sky=settle({gazeY:.5});
 assert.ok(panel>horizon && horizon>sky);
 assert.ok(panel<1.17&&sky>.90);
 const down=settle({gazeY:-.5},60,.3),up=settle({gazeY:.5},60,.3);
 assert.ok((1-up)/(1-sky)>(down-1)/(panel-1),'bright adaptation is faster');
 assert.ok(settle({sunDot:1})<horizon);
 const shaded=settle({exterior:2})/settle({exterior:5});
 const shadedPanel=settle({exterior:2,gazeY:-1})/settle({exterior:5,gazeY:-1});
 assert.ok(shaded>shadedPanel,'visible sky should increase the response to outside light');
 assert.ok(settle({exterior:2})>horizon);
 assert.ok(settle({fov:30,gazeY:-.3})>settle({fov:80,gazeY:-.3}));
 assert.ok(settle({gazeY:1,sunDot:1,exterior:9})>.90);
 assert.ok(settle({gazeY:-1,exterior:0})<1.17);
 assert.equal(as33MeEyeExposure(1,0,sample),1);
 assert.ok(Math.abs(settle({gazeY:-.5},30,1)-settle({gazeY:-.5},120,1))<1e-6);
 assert.ok(as33MeEyeExposure(1.05,.1,{...sample,gazeY:1})<1.05);
});
