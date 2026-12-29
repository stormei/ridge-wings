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

import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {createLiftFlowProbe} from '../src/atmosphere/lift-flow-probe.js';
import {floats} from '../src/scenery/airfield/ground.js';

test('screen picking recovers depth on a foreshortened streak and clears the stem on exit',t=>{
 const previous=globalThis.document;
 const label={style:{},remove(){this.removed=true;}};
 globalThis.document={createElement:()=>label,body:{append(){}}};
 t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 const owner={},canvas=new EventTarget();
 canvas.getBoundingClientRect=()=>({left:0,top:0,width:800,height:800});
 const probe=createLiftFlowProbe(owner,canvas);
 const camera={position:new Vector3(),updateMatrixWorld(){},
  matrixWorldInverse:{elements:Matrix.Identity().m},
  projectionMatrix:{elements:Matrix.PerspectiveFovRH(Math.PI/2,1,.1,10000).m}};
 const streaks={instanceCount:1,attributes:{
  start:floats([-50,0,-100],3),end:floats([150,0,-300],3),tint:floats([0,1,0,.6],4)
 }};
 canvas.dispatchEvent(Object.assign(new Event('pointermove'),{clientX:400,clientY:400}));
 probe.update({enabled:true,now:1,camera,focus:camera.position,height:()=>-90,streaks});
 const [stem]=owner.airfieldParts;
 assert.ok(stem.visible);
 assert.equal(stem.fillMode,Material.LineListDrawMode);
 assert.equal(stem.geometry.activeIndices,10);
 assert.deepEqual([...stem.geometry.attributes.position.array.slice(0,6)],[0,-86,-150,0,-75,-150]);
 assert.equal(label.textContent,'150 m away · 90 m above terrain');
 canvas.dispatchEvent(new Event('pointerleave'));
 assert.ok(label.hidden&&!stem.visible);
 probe.dispose();
 assert.ok(label.removed);
 assert.equal(owner.airfieldParts.length,0);
});
