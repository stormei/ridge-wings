import {group,mesh as piece,box} from './fixtures/as33.js';
import {angleBetween} from '../aircraft/as33-me/pilot-posing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ElectricDrive} from '../aircraft/as33-me/drive.js';
import {createAS33PanelControls} from '../aircraft/as33-me/panel-controls.js';

test('AS33 Me panel controls articulate and operate electrical buses and the native drive',()=>{
 const model=group(),parts={};
 for(const name of ['Left outboard toggle lever','Left avionics selector','Right avionics selector',
  'Right fascia rotary knob','Engine start button','Motor selector encoder','High-voltage isolation mushroom']){
  const mesh=piece(box(.01,.01,.01));
  mesh.name='D-KLME_new_|_'+name.replaceAll(' ','_')+'001';
  mesh.userData.as33FreshInstrument=true;
  model.attach(mesh);parts[name]=mesh;
 }
 const drive=new ElectricDrive(),navigation={powered:true},radioCompass={setPowered(value){this.powered=value;}};
 const panel=createAS33PanelControls(model,{drive,navigation,radioCompass});
 assert.ok(panel);
 assert.equal(panel.resolve(parts['Left outboard toggle lever']).id,'leftWiper');
 const toggle=parts['Left outboard toggle lever'].quaternion.clone();
 panel.actuate('leftWiper','click');
 assert.equal(panel.state.leftWiper,true);
 assert.ok(angleBetween(toggle,parts['Left outboard toggle lever'].quaternion)>.3);
 const selector=parts['Left avionics selector'].quaternion.clone();
 panel.actuate('flightBattery','rotate',-1);
 assert.equal(navigation.powered,false);
 assert.ok(angleBetween(selector,parts['Left avionics selector'].quaternion)>.5);
 panel.actuate('breaker','click');
 assert.equal(radioCompass.powered,false);
 panel.actuate('motorStart','click');
 panel.actuate('motorPower','rotate',1);
 assert.equal(drive.extended,true);
 assert.equal(drive.command,.05);
 panel.actuate('isolation','click');
 assert.equal(drive.isolated,true);
 assert.equal(drive.command,0);
 drive.step(.1,30,1.2);
 assert.equal(drive.travel,0);
 assert.equal(drive.toggle(),false);
 panel.reset();
 assert.equal(radioCompass.powered,true);
 assert.equal(navigation.powered,true);
 panel.dispose();
});
