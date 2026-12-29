import test from 'node:test';
import assert from 'node:assert/strict';
import {clubDay,fieldBoundary} from '../src/scenery/bjorli/m75-community.js';
import {m75For} from '../src/scenery/bjorli/m74-profile.js';
import {createRenderScaleController} from '../src/rendering/render-scale.js';
import {flightSize} from '../src/rendering/babylon/renderer.js';

test('M75 is local to the Bjorli field and supports comparison runs',()=>{
 assert.ok(m75For('?location=bjorli'));
 for(const q of ['location=bjorli&field75=0','location=bjorli&field74=0','location=molde&field75=1','location=bjorli&watereditor=1','location=bjorli&vegetationeditor=1'])assert.ok(!m75For(q));
});
test('club briefing stays on the pad and clear of the open apron',()=>{
 const mesh=clubDay(),g=mesh.geometry;
 for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
 g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 assert.ok(min.x>-31&&max.x<-14&&min.z>10&&max.z<28);
 assert.ok(Math.abs(min.y)<.001&&max.y<2.4);
 assert.ok(mesh.castShadow&&g.index.count<21000);
 g.dispose();mesh.material.dispose();
});
test('rail positions follow terrain without accumulating lift or repeated uploads',()=>{
 const mesh=fieldBoundary(),pos=mesh.geometry.attributes.position;
 const original=pos.array.slice(),h=(x,z)=>.05*x-.012*z;
 assert.ok(mesh.userData.ground(h));
 assert.ok(!mesh.userData.ground(h));
 for(let i=0;i<pos.count;i++){
  assert.ok(Math.abs(pos.getY(i)-original[i*3+1]-h(pos.getX(i),pos.getZ(i)))<1e-5);
  assert.ok(Math.hypot(pos.getX(i)-230.8,pos.getZ(i)-233.1)<100);
 }
 mesh.geometry.dispose();mesh.material.dispose();
});
test('adaptive landscape scaling preserves the native Me composite',()=>{
 const controller=createRenderScaleController();
 let scale=1;
 for(let now=0;now<=10000;now+=1000)scale=controller.update({fps:19,scale,min:.76,max:1,now});
 assert.equal(scale,.76);
 const size=flightSize(1440,900,scale,true,false,1);
 assert.equal(size.outputWidth,1440);
 assert.equal(size.outputHeight,900);
 assert.equal(size.height,684);
});
