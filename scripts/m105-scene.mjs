// Isolate CPU hierarchy, rigid group preparation and panel traversal from GPU timing.
import {createWingFlex} from '../src/aircraft/wing-flex.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {loadAS33Player} from '../aircraft/as33/player.js';
import {decodeVisibility} from '../aircraft/as33-me/master-visibility.js';
import {readMeDeck} from '../src/rendering/babylon/me-deck.js';
import {createNativePanel} from '../src/rendering/babylon/me-panel.js';
import {meBatchKey,createRigidFittings} from '../src/rendering/babylon/me-rigid.js';
import {createFlightRoot} from '../src/aircraft/flight-part.js';

const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
scene.useRightHandedSystem=true;
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})};
const bytes=name=>readFileSync(new URL('../aircraft/as33-me/'+name,import.meta.url));
const url='AS33-Me-electric-v1.glb';
const {visual,glider}=await loadAS33Player({scene,url,isMe:true,bytes:bytes(url),
 pilotBytes:bytes('AS33-Me-pilot-fit.glb'),visibility:decodeVisibility(gunzipSync(bytes('master-visibility.bin'))),
 imageDecoder:()=>({width:2,height:2,close(){}})});
const root=createFlightRoot(scene);
const wing=createWingFlex(visual.model,{span:9,branch:null,shaderDeformation:true});
root.attach(visual.model);
visual.setCockpitView(true);
const panel=createNativePanel(scene,await readMeDeck(glider,true),meBatchKey);
const rigid=createRigidFittings(scene,visual.model,panel.parts);
const transforms=[],lists=[],combined=[];
let visits=0;
function visit(){visits++;}
for(let i=0;i<1200;i++){
 scene.incrementRenderId();
 root.position.set(62342+i*.5,1001,-45678);
 Quaternion.RotationYawPitchRollToRef(.9,.11,Math.sin(i*.01),root.quaternion);
 visual.pose(1/60,{groundSpeed:30,roll:Math.cos(i*.01),pitch:.5,yaw:-.3,gearUp:0,brake:.25,flapIndex:5,canopy:0});
 const a=performance.now();
 root.updateMatrixWorld();
 const b=performance.now();
 rigid.begin();
 panel.traverse(root,visit,visit);
 const c=performance.now();
 if(i>=200){transforms.push(b-a);lists.push(c-b);combined.push(c-a);}
}
function report(samples){
 samples.sort((a,b)=>a-b);
 return [samples[499],samples[949],samples[989]].map(x=>+x.toFixed(4));
}
console.log({visits,groups:rigid.size,panel:panel.parts.size,percentiles:'p50/p95/p99 ms',
 transforms:report(transforms),lists:report(lists),combined:report(combined)});
panel.dispose();rigid.dispose();wing.dispose();visual.dispose();root.dispose();delete globalThis.document;engine.dispose();
