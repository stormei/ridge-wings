import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanInputSettings,axisInput,defaultButtons,heldAircraftControls,readControllers,selectController} from '../src/flight/input-settings.js';
test('controller discovery tolerates blocked APIs and sparse/disconnected slots',()=>{
 assert.ok(readControllers({}).error);
 assert.ok(readControllers({getGamepads(){throw new Error('SecurityError');}}).error);
 const stick={id:'stick',connected:true};assert.deepEqual(readControllers({getGamepads:()=>[null,{connected:false},stick]}).pads,[stick]);
});
test('automatic mode recovers stale IDs, while explicit selection and keyboard are respected',()=>{
 const stick={id:'new-stick'},other={id:'pedals'},pads=[stick,other];
 assert.equal(selectController(pads,{mode:'auto',device:'old-id'}),stick);
 assert.equal(selectController(pads,{mode:'auto',device:'pedals'}),other);
 assert.equal(selectController(pads,{mode:'joystick',device:'old-id'}),null);
 assert.equal(selectController(pads,{mode:'joystick',device:''}),stick);
 assert.equal(selectController(pads,{mode:'keyboard'}),null);
});
test('older profiles gain unassigned aircraft systems without losing mappings',()=>{const p=cleanInputSettings({profiles:{stick:{buttons:{view:4}}}}).profiles.stick;assert.equal(p.buttons.view,4);for(const key of ['wheelBrake','flapsUp','flapsDown','trimUp','trimDown','trimReset'])assert.equal(p.buttons[key],-1);});
test('held brakes and trim release on button release or disconnect',()=>{const bindings={wheelBrake:0,trimUp:1,trimDown:2},pad={buttons:[{value:.7},{value:1},{value:0}]};assert.deepEqual(heldAircraftControls(pad,bindings),{wheelBrake:.7,trimDirection:1});pad.buttons[2].value=1;assert.equal(heldAircraftControls(pad,bindings).trimDirection,0);assert.deepEqual(heldAircraftControls(null,bindings),{wheelBrake:0,trimDirection:0});});
test('defaults preserve automatic input and old gamepad actions',()=>{assert.equal(cleanInputSettings().mode,'auto');assert.equal(defaultButtons.view,3);});
test('profiles sanitize indices and clamp deadzone',()=>{const c=cleanInputSettings({mode:'keyboard',profiles:{stick:{deadzone:2,buttons:{view:200,gear:5},axes:{elevator:{index:1,invert:true},rudder:{index:900}}}}});assert.equal(c.mode,'keyboard');assert.equal(c.profiles.stick.deadzone,.4);assert.equal(c.profiles.stick.buttons.view,3);assert.equal(c.profiles.stick.buttons.gear,5);assert.equal(c.profiles.stick.axes.rudder,undefined);});
test('axis mapping supports reversal, deadzone and disconnected axes',()=>{const p={axes:[.02,.8]};assert.equal(axisInput(p,{index:0},.08),0);assert.ok(axisInput(p,{index:1,invert:true},.08)<0);assert.equal(axisInput(p,{index:-1}),0);assert.equal(axisInput(p,{index:8}),0);});
