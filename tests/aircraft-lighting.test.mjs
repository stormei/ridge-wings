import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {exteriorSkyDirection} from '../src/aircraft/aircraft-lighting.js';

test('exterior skylight is normalized, sky-dominant and follows the world sun',()=>{
 const up=new Vector3(0,1,0),sun=new Vector3(1,.4,0).normalize(),out=new Vector3();
 assert.equal(exteriorSkyDirection(out,up,sun),out);
 assert.ok(Math.abs(out.length()-1)<1e-12);
 assert.ok(out.y>.98&&out.x>0);
 assert.deepEqual(up.asArray(),[0,1,0]);
 exteriorSkyDirection(out,up,new Vector3(-1,.4,0).normalize());
 assert.ok(out.x<0&&out.y>.98);
});
test('sky fill remains above the aircraft even with the sun below the horizon',()=>{
 const out=exteriorSkyDirection(new Vector3(),new Vector3(0,1,0),new Vector3(0,-1,0));
 assert.deepEqual(out.asArray(),[0,1,0]);
});
