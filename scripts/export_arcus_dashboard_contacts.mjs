import fs from 'node:fs';import * as T from 'three';import {GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';import {arcusInstrumentLayout}from '../src/aircraft/arcus/arcus-instrument-finish.js';
async function scene(n){const b=fs.readFileSync(new URL('../public/models/arcus-s/'+n,import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'AO_GEOMETRY',loadTexture:async()=>new T.Texture()}));return(await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new T.Texture()),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets}),result={panels:[],coamings:[],gauges:[arcusInstrumentLayout(0),arcusInstrumentLayout(1)]};
api.model.updateMatrixWorld(true);const inverse=api.model.matrixWorld.clone().invert();
api.model.traverse(o=>{if(!o.isMesh)return;const panel=o.userData.arcusInstrumentRole==='panel',coaming=o.userData.arcusShellRole==='panel-coaming';if(!panel&&!coaming)return;
 const matrix=inverse.clone().multiply(o.matrixWorld),g=o.geometry,p=g.attributes.position,v=new T.Vector3(),points=Array.from({length:p.count},(_,i)=>v.fromBufferAttribute(p,i).applyMatrix4(matrix).toArray()),row={seat:panel?o.material.userData.arcusInstrumentSeat:/(REAR)/.test(o.userData.simulator_node_name??o.name)?1:0,positions:points,indices:g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i)};
 if(panel){const uv=g.attributes.uv2;if(!uv)throw Error('Panel contact UV missing');row.uv=Array.from({length:uv.count},(_,i)=>[uv.getX(i),uv.getY(i)]);result.panels.push(row);}else result.coamings.push(row);
});
fs.writeFileSync(process.argv[2]??'/tmp/arcus-dashboard-contacts.json',JSON.stringify(result));api.dispose();assets.dispose();
