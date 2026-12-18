import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atmosphereTierFor,atmosphereProfiles} from '../src/rendering/babylon/atmosphere-profile.js';
import {createDirectionalSky} from '../src/rendering/babylon/sky-irradiance.js';

const bytes=await readFile(new URL('../node_modules/@takram/three-atmosphere/assets/scattering.bin',import.meta.url));
const scattering=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);

test('atmosphere profiles require explicit selection and leave existing weather presets independent',()=>{
 for(const s of ['', '?clouds=cinematic','?atmosphere=invalid','?atmosphere=constructor']){
  assert.equal(atmosphereTierFor(s),0);
 }
 for(const [i,name] of atmosphereProfiles.entries()){
  assert.equal(atmosphereTierFor('?aircraft=as33me&atmosphere='+name),i);
 }
});

test('the sky lobe rotates about the world vertical with the sun, without a camera dependency',()=>{
 const {update,direction,tint}=createDirectionalSky(scattering);
 const east={x:.8,y:.6,z:0},north={x:0,y:.6,z:-.8};
 update(east,1500,1);
 const horizontal=direction.x,colour=tint.asArray();
 assert.ok(horizontal>.05&&direction.y>.8);
 assert.ok(tint.x<tint.z);
 update(north,1500,1);
 assert.equal(direction.x,0);
 assert.ok(Math.abs(direction.z+horizontal)<1e-7);
 assert.deepEqual(tint.asArray(),colour);
 assert.deepEqual(east,{x:.8,y:.6,z:0});
 update(north,1500,.23);
 assert.ok(Math.abs(direction.z)<horizontal&&tint.z<colour[2]);
 update(north,1500,0);
 assert.deepEqual(direction.asArray(),[0,1,-0,0]);
 assert.deepEqual(tint.asArray(),[1,1,1]);
});

test('sky integral stays normalized at low sun, zenith, night and scattering table limits',()=>{
 const {update,direction,tint}=createDirectionalSky(scattering);
 for(const y of [-1,-.2,0,.19,.99999999,1])for(const h of [-400,0,1600,8000,70000]){
  update({x:0,y,z:Math.sqrt(1-y*y)},h,1);
  assert.ok(Math.abs(Math.hypot(direction.x,direction.y,direction.z)-1)<1e-6);
  assert.ok(tint.asArray().every(c=>c>=.85&&c<=1.15));
  if(y<0)assert.equal(direction.w,0);
 }
});
