import fs from 'node:fs';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {AircraftMap} from '../src/aircraft/gltf-materials.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
const engine=new NullEngine({useHighPrecisionMatrix:true}),world=new Scene(engine);world.useRightHandedSystem=true;
import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';import {arcusInstrumentLayout}from '../src/aircraft/arcus/arcus-instrument-finish.js';
async function scene(name){
 const url=new URL('../public/models/arcus-s/'+name,import.meta.url);
 return (await loadFlightGLTF(world,url,{bytes:fs.readFileSync(url),imageDecoder:()=>({width:1,height:1})})).scene;
}
const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new AircraftMap({width:1,height:1})),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets}),result={panels:[],coamings:[],gauges:[arcusInstrumentLayout(0),arcusInstrumentLayout(1)]};
api.model.updateMatrixWorld(true);const inverse=api.model.node.getWorldMatrix().clone().invert();
api.model.traverse(o=>{if(!o.isMesh)return;const panel=o.userData.arcusInstrumentRole==='panel',coaming=o.userData.arcusShellRole==='panel-coaming';if(!panel&&!coaming)return;
 const matrix=o.node.getWorldMatrix().multiply(inverse),g=o.geometry,p=g.attributes.position,v=new Vector3(),points=Array.from({length:p.count},(_,i)=>Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),matrix,v).asArray()),row={seat:panel?o.material.userData.arcusInstrumentSeat:/(REAR)/.test(o.userData.simulator_node_name??o.name)?1:0,positions:points,indices:g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i)};
 if(panel){const uv=g.attributes.uv2;if(!uv)throw Error('Panel contact UV missing');row.uv=Array.from({length:uv.count},(_,i)=>[uv.getX(i),uv.getY(i)]);result.panels.push(row);}else result.coamings.push(row);
});
fs.writeFileSync(process.argv[2]??'/tmp/arcus-dashboard-contacts.json',JSON.stringify(result));api.dispose();assets.dispose();
engine.dispose();
