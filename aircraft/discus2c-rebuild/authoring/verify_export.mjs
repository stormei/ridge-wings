import fs from 'node:fs';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {loadFlightGLTF} from '../../../src/aircraft/flight-gltf.js';
import {flightBounds} from '../../../src/aircraft/flight-bounds.js';
const base='aircraft/discus2c-rebuild/';const b=fs.readFileSync(base+'discus2c-rebuilt.glb');const jl=b.readUInt32LE(12);const d=JSON.parse(b.subarray(20,20+jl));
for(const name of ['DISCUS_REBUILT','RB | Canopy acrylic surface','RB | Full-depth moulded glare shield','RB | Fuselage NURBS Left skin'])assert(d.nodes.some(n=>n.name===name),name);
assert(!d.nodes.some(n=>/REF_GF|ARCHIVE \||NURBS \| Editable|V4 \||DISCUS2C_ORIGINAL/.test(n.name??'')));assert.equal(d.images?.length??0,0);
let triangles=0;for(const m of d.meshes)for(const p of m.primitives){assert.equal(p.mode??4,4);triangles+=d.accessors[p.indices].count/3;}
const engine=new NullEngine({useHighPrecisionMatrix:true});
const scene=new Scene(engine);scene.useRightHandedSystem=true;
const asset=await loadFlightGLTF(scene,base+'discus2c-rebuilt.glb',{bytes:b});
const {size}=flightBounds(asset.scene);
assert(Math.abs(size.x-17.81080246)<.0001);let vertexCount=0;
asset.scene.traverse(o=>{assert(o.matrixWorld.elements.every(Number.isFinite));if(o.isMesh){const p=o.geometry.attributes.position;for(let i=0;i<p.array.length;i++)assert(Number.isFinite(p.array[i]));vertexCount+=p.count;}});
asset.dispose();engine.dispose();
const audit={file:base+'discus2c-rebuilt.glb',bytes:b.length,triangles,meshNodes:d.nodes.filter(n=>n.mesh!==undefined).length,vertices:vertexCount,boundsM:size.asArray(),embeddedImages:d.images?.length??0,animations:d.animations?.length??0,checks:['Geometry loads in Babylon.js','17.81080246 m native imported span retained within 0.1 mm','Finite mesh vertices and world transforms','NURBS-faired exterior, canopy, cockpit and full-depth shroud included','No imported reference nodes or image assets in export'],limitations:['Static model: simulator systems and animations are not implemented','Blender procedural surface grain is not baked into the GLB','NURBS fairing refines the previous approximation; prior reference-comparison percentages no longer certify this revision']};fs.writeFileSync(base+'export-audit.json',JSON.stringify(audit,null,2)+'\n');console.log(JSON.stringify(audit,null,2));
