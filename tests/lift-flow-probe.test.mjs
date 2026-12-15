import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainObscuresAirflow} from '../src/atmosphere/lift-flow-probe.js';

test('the airflow probe skips a streak hidden by an intervening ridge',()=>{
 const camera={x:0,y:300,z:0},streak={x:1500,y:600,z:0};
 const ridge=(x,z)=>x>640&&x<840&&Math.abs(z)<85?590:0;
 assert.equal(terrainObscuresAirflow(camera,streak,ridge),true);
 assert.equal(terrainObscuresAirflow(camera,{...streak,z:260},ridge),false);
 assert.equal(terrainObscuresAirflow(camera,streak,()=>0),false);
});
