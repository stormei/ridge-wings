import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {bindPoseTracks} from '../aircraft/as33/pose-tracks.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);scene.useRightHandedSystem=true;
import {CockpitState} from '../aircraft/discus2c-rebuild/cockpit-state.js';import {CONTROLS,performControl,DECORATIVE_CONTROLS} from '../aircraft/discus2c-rebuild/cockpit-controls.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../reference-only/discus-msfs/full-import');
const loaded=[];for(const label of ['exterior','interior']){const d=JSON.parse(fs.readFileSync(path.join(root,label+'.gltf')));for(const b of d.buffers)b.uri='data:application/octet-stream;base64,'+fs.readFileSync(path.join(root,b.uri)).toString('base64');delete d.images;delete d.textures;d.materials=[{}];for(const mesh of d.meshes)for(const p of mesh.primitives)p.material=0;const g=await loadFlightGLTF(scene,label+'.gltf',{bytes:Buffer.from(JSON.stringify(d))});
 const mixer=bindPoseTracks(g.scene,g.animations);
 const actions=g.animations.map(clip=>({clip,action:mixer.actions.get(clip.name)}));
 loaded.push({label,g,mixer,actions});}
const nodes=new Set(loaded.flatMap(({g})=>{const names=[];g.scene.traverse(o=>names.push(o.name.toUpperCase()));return names;}));
const neutral=name=>/wingflex|aileron|rudder_percent|elevator_percent|stickforeaft|sticklr|pedal|trim_anim|yawstring/i.test(name)?.5:0;
function pose(fractions){for(const {g,mixer,actions} of loaded){for(const {clip,action} of actions)action.time=(fractions[clip.name]??neutral(clip.name))*clip.duration;mixer.update(0);g.scene.updateMatrixWorld(true);}const values=[];for(const {g} of loaded)g.scene.traverse(o=>values.push(...o.matrixWorld.elements));assert.ok(values.every(Number.isFinite));return values;}
const results=[];for(const control of CONTROLS){const found=control.nodes.filter(n=>nodes.has(n.toUpperCase()));assert.ok(found.length,control.id+' has no source node');for(const gesture of ['click','rotate'].filter(g=>control[g]))for(const direction of (gesture==='rotate'?[1,-1]:[1])){const m=new CockpitState();if(direction<0){m.state.vent=.5;m.state.spoilers=.5;m.state.brake=.5;m.state.vsiRing=.5;}const beforeFractions=m.animations(),before=pose(beforeFractions),old=JSON.stringify({...m.state,message:''});assert.equal(performControl(m,control.id,gesture,direction),true,control.id);const fractions=m.animations(),after=pose(fractions);const changedClips=Object.keys(fractions).filter(k=>(fractions[k]??neutral(k))!==(beforeFractions[k]??neutral(k)));const moving=after.some((v,i)=>Math.abs(v-before[i])>1e-7);const stateChange=JSON.stringify({...m.state,message:''})!==old;
 // Screen-only controls need state changes; every changed source animation must actually move geometry.
 assert.ok(moving||stateChange,control.id+' '+gesture+' has no effect');
 if(changedClips.length)assert.ok(moving,control.id+' '+gesture+' animations did not move: '+changedClips.join(','));
 for(const name of changedClips)assert.ok(loaded.some(x=>x.actions.some(a=>a.clip.name===name)),control.id+' missing clip '+name);
 results.push({id:control.id,label:control.label,gesture,direction,sourceNodes:found,changedClips,movingGeometry:moving,stateChange,result:'pass'});
}}
for(const {g,mixer} of loaded){mixer.dispose();g.dispose();}engine.dispose();
const report={controls:CONTROLS.length,uniqueGestures:CONTROLS.reduce((n,c)=>n+Number(Boolean(c.click))+Number(Boolean(c.rotate)),0),cases:results.length,passed:results.length,unassignedSourceMeshes:DECORATIVE_CONTROLS,limitations:['Independent bench logic; no full MSFS runtime.','CB4 has no circuit binding in supplied XML and is tested as a spare.','Encoder pushes without source screen callbacks are animation tests.'],results};fs.writeFileSync(path.join(root,'cockpit-control-audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({controls:report.controls,cases:report.cases,passed:report.passed,unassigned:DECORATIVE_CONTROLS.length}));
